import axios, {
  AxiosError,
  AxiosInstance,
  AxiosRequestConfig,
  InternalAxiosRequestConfig,
} from 'axios';
import type { WpConfig } from '@models/config';
import { isBrowser } from '@utils/env';
import {
  applicationPasswordHeader,
  type ApplicationPassword,
  getAuthToken,
  getOrigin,
  getRestRoot,
  getSessionId,
  isSecureUrl,
  refreshAuthToken,
  resolveRefreshUrl,
} from '@utils/auth';

export interface WpRestConfig {
  /** REST root, e.g. `https://example.com/wp-json` (a trailing `/wp/v2` is removed). */
  baseURL: string;
  /** Request timeout in ms. Default 10000. */
  timeout?: number;
  headers?: Record<string, string>;
  /** Absolute refresh endpoint. Defaults to `<baseURL>/jwt-auth/v1/token/refresh`. */
  refreshUrl?: string;
  /** Refresh the access token and retry once on 401. Default true. */
  autoRefreshToken?: boolean;
  /** Send cookies with requests (HttpOnly refresh-token cookie setups). */
  withCredentials?: boolean;
  /** Extra origins that may receive the access token. The baseURL origin is always allowed. */
  trustedOrigins?: string[];
  /** Query parameters merged into every GET request. */
  defaultParams?: Record<string, any>;
  /** Log method and URL of each request. */
  debug?: boolean;
  /**
   * Attach the token from token storage. Default: only in the browser. On a server the
   * storage is shared by every request, so stored tokens are never used there.
   */
  useStoredToken?: boolean;
  /** **Server-side only.** WordPress Application Password, sent as HTTP Basic auth. */
  applicationPassword?: ApplicationPassword;
}

/** Per-request options understood by `WpRestClient`. */
export interface WpRequestConfig extends AxiosRequestConfig {
  /** Do not attach the access token to this request. */
  skipAuth?: boolean;
  /** Do not refresh and retry this request on 401 (e.g. the login request itself). */
  skipAuthRefresh?: boolean;
}

interface InternalConfig extends InternalAxiosRequestConfig {
  skipAuth?: boolean;
  skipAuthRefresh?: boolean;
  _retry?: boolean;
  _authAttached?: boolean;
  /** The session the request was made in. */
  _session?: number;
}

/** Error thrown for every failed request made through `WpRestClient`. */
export class WpApiError extends Error {
  /** HTTP status, if the server answered. */
  readonly status?: number;
  /** WordPress error code, e.g. `rest_post_invalid_id`. */
  readonly code?: string;
  /** Response body, if any. Not included in `message`. */
  readonly data?: unknown;
  /** Axios-compatible shape, so `error.response?.status` checks keep working. */
  readonly response?: { status: number; data: unknown };

  constructor(message: string, init: { status?: number; code?: string; data?: unknown } = {}) {
    super(message);
    this.name = 'WpApiError';
    this.status = init.status;
    this.code = init.code;
    this.data = init.data;
    if (init.status !== undefined) this.response = { status: init.status, data: init.data };
  }
}

export const toWpApiError = (error: unknown): WpApiError => {
  if (error instanceof WpApiError) return error;
  if (axios.isAxiosError(error)) {
    const err = error as AxiosError<any>;
    if (axios.isCancel(error)) return new WpApiError('Request canceled', { code: err.code });
    if (err.response) {
      const body = err.response.data;
      const wpMessage = typeof body?.message === 'string' ? body.message : undefined;
      return new WpApiError(wpMessage || `Request failed with status ${err.response.status}`, {
        status: err.response.status,
        code: typeof body?.code === 'string' ? body.code : undefined,
        data: body,
      });
    }
    if (err.request) {
      return new WpApiError(
        err.code === 'ECONNABORTED' ? 'Request timed out' : 'No response received from server',
        { code: err.code }
      );
    }
    return new WpApiError(err.message);
  }
  return new WpApiError(error instanceof Error ? error.message : String(error));
};

export interface WpResponseMeta<T> {
  data: T;
  headers: Record<string, string>;
  /** `X-WP-Total`, if present. */
  total?: number;
  /** `X-WP-TotalPages`, if present. */
  totalPages?: number;
}

const headerNumber = (value: unknown): number | undefined => {
  const n = Number(value);
  return value !== undefined && value !== null && value !== '' && Number.isFinite(n)
    ? n
    : undefined;
};

export class WpRestClient {
  /** The underlying axios instance. Requests made on it get the same auth handling. */
  public readonly client: AxiosInstance;
  private readonly options: WpRestConfig;
  private readonly trustedOrigins: Set<string>;
  private readonly basicAuth?: string;

  constructor(config: Partial<WpRestConfig> = {}) {
    const baseURL = config.baseURL ? getRestRoot(config.baseURL) : '';
    this.options = { autoRefreshToken: true, useStoredToken: isBrowser, ...config, baseURL };
    if (config.applicationPassword) {
      this.basicAuth = applicationPasswordHeader(config.applicationPassword, baseURL);
    }

    this.trustedOrigins = new Set(
      [baseURL || '/', ...(config.trustedOrigins ?? [])]
        .map((url) => getOrigin(url))
        .filter((origin): origin is string => !!origin)
    );

    this.client = axios.create({
      baseURL,
      timeout: config.timeout ?? 10000,
      withCredentials: !!config.withCredentials,
      headers: {
        'Content-Type': 'application/json',
        ...(config.headers || {}),
      },
      // Node.js only (browsers follow redirects themselves). `Authorization` and cookies are
      // already removed when a redirect leaves the origin; configured headers may be secret too.
      beforeRedirect: (options: Record<string, any>) => {
        if (this.isTrustedUrl(String(options.href))) return;
        const configured = Object.keys(config.headers ?? {}).map((name) => name.toLowerCase());
        for (const name of Object.keys(options.headers ?? {})) {
          const lower = name.toLowerCase();
          if (configured.includes(lower) && !/^(accept|content-type)$/.test(lower)) {
            delete options.headers[name];
          }
        }
      },
    });

    this.setupInterceptors();
  }

  /** Builds a client from a `WpConfig` (as given to `WpConfigProvider`). */
  static fromConfig(config: WpConfig): WpRestClient {
    return new WpRestClient({
      baseURL: config.restUrl || '',
      timeout: config.timeout,
      headers: config.headers,
      refreshUrl: resolveRefreshUrl(config),
      withCredentials: config.withCredentials,
      trustedOrigins: [
        ...(config.trustedOrigins ?? []),
        ...[config.authUrl, config.refreshUrl, config.logoutUrl, config.graphqlUrl].filter(
          (url): url is string => !!url
        ),
      ],
      defaultParams: config.defaultParams,
      debug: config.debug,
      applicationPassword: config.applicationPassword,
    });
  }

  /** True if the access token may be sent to `url`. */
  isTrustedUrl(url: string): boolean {
    const origin = getOrigin(url);
    return origin !== null && this.trustedOrigins.has(origin);
  }

  private get refreshUrl(): string {
    return (
      this.options.refreshUrl ||
      resolveRefreshUrl({
        restUrl: this.options.baseURL,
        withCredentials: this.options.withCredentials,
      })
    );
  }

  private setupInterceptors() {
    this.client.interceptors.request.use((config: InternalConfig) => {
      const url = this.client.getUri(config);
      const trusted = this.isTrustedUrl(url);
      config._session ??= getSessionId();

      // Never send credentials to an origin we were not configured for. Configured headers may
      // hold some too (API keys, nonces); headers given with the request itself are kept.
      if (!trusted) {
        config.headers.delete('Authorization');
        for (const [name, value] of Object.entries(this.options.headers ?? {})) {
          if (/^(accept|content-type)$/i.test(name)) continue;
          if (config.headers.get(name) === value) config.headers.delete(name);
        }
        config.withCredentials = false;
      } else if (!config.skipAuth && !config.headers.has('Authorization')) {
        const token = !this.basicAuth && this.options.useStoredToken ? getAuthToken() : null;
        if (this.basicAuth) {
          if (!isSecureUrl(url)) {
            throw new Error(
              'wp-react: applicationPassword is only sent over https (or to localhost).'
            );
          }
          config.headers.set('Authorization', this.basicAuth);
        } else if (token) {
          config.headers.set('Authorization', `Bearer ${token}`);
          config._authAttached = true;
        }
      }

      if (this.options.debug) {
        console.debug(`[wp-react] ${(config.method || 'get').toUpperCase()} ${url}`);
      }
      return config;
    });

    this.client.interceptors.response.use(
      (response) => response,
      async (error: AxiosError) => {
        const original = error.config as InternalConfig | undefined;

        const canRetry =
          this.options.autoRefreshToken &&
          !this.basicAuth &&
          this.options.useStoredToken &&
          error.response?.status === 401 &&
          original &&
          !original._retry &&
          !original.skipAuth &&
          !original.skipAuthRefresh &&
          // The session it belongs to is over: never repeat it as the next user.
          original._session === getSessionId() &&
          this.isTrustedUrl(this.client.getUri(original));

        if (!canRetry) return Promise.reject(toWpApiError(error));

        original._retry = true;
        let newToken: string | null;
        try {
          newToken = await refreshAuthToken(this.refreshUrl, {
            withCredentials: this.options.withCredentials,
          });
        } catch {
          // refreshAuthToken has cleared the tokens; report the original 401.
          return Promise.reject(toWpApiError(error));
        }
        if (!newToken) return Promise.reject(toWpApiError(error));

        original.headers.set('Authorization', `Bearer ${newToken}`);
        return this.client.request(original);
      }
    );
  }

  private async run<T>(request: () => Promise<{ data: T }>): Promise<T> {
    try {
      return (await request()).data;
    } catch (error) {
      throw toWpApiError(error);
    }
  }

  /**
   * Sends a GET request to the WordPress REST API.
   * @param endpoint API endpoint (e.g., '/wp/v2/posts')
   * @param params Query parameters, merged over `defaultParams`.
   */
  get<T>(endpoint: string, params?: Record<string, any>, config?: WpRequestConfig): Promise<T> {
    return this.run(() =>
      this.client.get<T>(endpoint, {
        ...config,
        params: { ...this.options.defaultParams, ...params },
      })
    );
  }

  /** GET that also returns response headers and WordPress pagination totals. */
  async getWithMeta<T>(
    endpoint: string,
    params?: Record<string, any>,
    config?: WpRequestConfig
  ): Promise<WpResponseMeta<T>> {
    try {
      const response = await this.client.get<T>(endpoint, {
        ...config,
        params: { ...this.options.defaultParams, ...params },
      });
      const headers: Record<string, string> = {};
      Object.entries(response.headers ?? {}).forEach(([key, value]) => {
        if (value !== undefined && value !== null) headers[key.toLowerCase()] = String(value);
      });
      return {
        data: response.data,
        headers,
        total: headerNumber(headers['x-wp-total']),
        totalPages: headerNumber(headers['x-wp-totalpages']),
      };
    } catch (error) {
      throw toWpApiError(error);
    }
  }

  /** Sends a POST request to the WordPress REST API. */
  post<T>(endpoint: string, data?: unknown, config?: WpRequestConfig): Promise<T> {
    return this.run(() => this.client.post<T>(endpoint, data, config));
  }

  /** Sends a PUT request to the WordPress REST API. */
  put<T>(endpoint: string, data?: unknown, config?: WpRequestConfig): Promise<T> {
    return this.run(() => this.client.put<T>(endpoint, data, config));
  }

  /** Sends a PATCH request to the WordPress REST API. */
  patch<T>(endpoint: string, data?: unknown, config?: WpRequestConfig): Promise<T> {
    return this.run(() => this.client.patch<T>(endpoint, data, config));
  }

  /** Sends a DELETE request to the WordPress REST API. */
  delete<T>(endpoint: string, config?: WpRequestConfig): Promise<T> {
    return this.run(() => this.client.delete<T>(endpoint, config));
  }
}
