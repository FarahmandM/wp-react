import { ClientError, GraphQLClient, RequestDocument, Variables } from 'graphql-request';
import type { WpConfig } from '@models/config';
import {
  applicationPasswordHeader,
  type ApplicationPassword,
  getAuthToken,
  getOrigin,
  getSessionId,
  isTokenExpired,
  refreshAuthToken,
  resolveRefreshUrl,
} from '@utils/auth';
import { isBrowser } from '@utils/env';
import { getConfig } from '@core/config';

export interface WpGraphQLConfig {
  /** WPGraphQL endpoint, e.g. `https://example.com/graphql`. */
  endpoint: string;
  headers?: Record<string, string>;
  /** Refresh the access token and retry once on 401. Default true. */
  autoRefreshToken?: boolean;
  /** Absolute JWT refresh endpoint. */
  refreshUrl?: string;
  /**
   * Send cookies with the token refresh request (HttpOnly refresh cookie). GraphQL requests
   * themselves authenticate with the access token and send cookies to the same origin only:
   * WPGraphQL answers other origins with `Access-Control-Allow-Origin: *`, which browsers
   * refuse for requests with cookies.
   */
  withCredentials?: boolean;
  /** Request timeout in ms. Default 10000. */
  timeout?: number;
  /** Custom `fetch` implementation (SSR polyfills, instrumentation, tests). */
  fetch?: typeof fetch;
  /** Attach the token from token storage. Default: only in the browser (see WpRestClient). */
  useStoredToken?: boolean;
  /** **Server-side only.** WordPress Application Password, sent as HTTP Basic auth. */
  applicationPassword?: ApplicationPassword;
}

interface GraphQLClientResponse<T> {
  data: T;
  errors?: unknown;
  extensions?: unknown;
  headers: Headers;
  status: number;
}

const statusOf = (error: unknown): number | undefined =>
  error instanceof ClientError ? error.response.status : (error as any)?.response?.status;

const timeoutSignal = (ms: number): AbortSignal | undefined =>
  typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function'
    ? AbortSignal.timeout(ms)
    : undefined;

/** The request is cancelled when either the timeout or the caller's signal fires. */
const requestSignal = (ms: number, signal?: AbortSignal): AbortSignal | undefined => {
  const timeout = timeoutSignal(ms);
  if (!signal) return timeout;
  if (!timeout) return signal;
  return typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout]) : signal;
};

const MAX_REDIRECTS = 5;

/**
 * `fetch` for servers that does not take configured headers (which may hold an API key) along
 * when a redirect leaves the endpoint's origin; `fetch` itself only removes `Authorization`.
 * Browsers hide redirects from scripts, and headers in browser code are public anyway.
 */
const redirectSafeFetch =
  (fetcher: typeof fetch, configured: string[]): typeof fetch =>
  async (input, init) => {
    let url = input instanceof Request ? input.url : String(input);
    let request: RequestInit = { ...init, redirect: 'manual' };
    for (let i = 0; i <= MAX_REDIRECTS; i++) {
      const response = await fetcher(i === 0 ? input : url, request);
      const location = response.headers?.get('location');
      if (![301, 302, 303, 307, 308].includes(response.status) || !location) return response;
      void response.body?.cancel().catch(() => undefined);

      const next = new URL(location, url);
      const headers = new Headers(request.headers);
      if (next.origin !== new URL(url).origin) {
        for (const name of ['authorization', 'cookie', ...configured]) {
          if (!/^(accept|content-type)$/i.test(name)) headers.delete(name);
        }
      }
      request = { ...request, headers };
      // Like fetch: these turn a POST into a GET without a body.
      if (response.status < 307) {
        headers.delete('content-type');
        request = { ...request, method: 'GET', body: undefined };
      }
      url = next.href;
    }
    throw new Error('wp-react: too many redirects from the GraphQL endpoint');
  };

/** Per-request options. */
export interface WpGraphQLRequestOptions {
  /** Cancels the request (React Query passes one to query functions). */
  signal?: AbortSignal;
}

/**
 * A failed GraphQL request with a readable message: the first GraphQL error, or the HTTP status.
 * `errors` holds every GraphQL error and `data` any partial data.
 */
export class WpGraphQLError extends Error {
  readonly status?: number;
  readonly errors?: Array<{ message: string; [key: string]: unknown }>;
  readonly data?: unknown;
  constructor(
    message: string,
    init: { status?: number; errors?: WpGraphQLError['errors']; data?: unknown } = {}
  ) {
    super(message);
    this.name = 'WpGraphQLError';
    this.status = init.status;
    this.errors = init.errors;
    this.data = init.data;
  }
}

/** Turns graphql-request's `ClientError` (whose message embeds the whole response) into a `WpGraphQLError`. */
export const toGraphQLError = (error: unknown): Error => {
  if (error instanceof WpGraphQLError) return error;
  if (error instanceof ClientError) {
    const { status, errors, data } = error.response as {
      status: number;
      errors?: Array<{ message: string }>;
      data?: unknown;
    };
    const message = errors?.[0]?.message ?? `GraphQL request failed with status ${status}`;
    return new WpGraphQLError(message, { status, errors, data });
  }
  return error instanceof Error ? error : new Error(String(error));
};

export class WpGraphQLClient {
  private readonly client: GraphQLClient;
  private readonly config: WpGraphQLConfig;
  private readonly basicAuth?: string;

  constructor(config: Partial<WpGraphQLConfig> = {}) {
    // Ignore explicit `undefined`s so they don't override defaults.
    const defined = Object.fromEntries(
      Object.entries(config).filter(([, value]) => value !== undefined)
    ) as Partial<WpGraphQLConfig>;
    this.config = {
      autoRefreshToken: true,
      useStoredToken: isBrowser,
      timeout: 10000,
      ...defined,
      endpoint: config.endpoint ?? getConfig().graphqlUrl ?? '',
      headers: { 'Content-Type': 'application/json', ...(config.headers || {}) },
    };
    if (this.config.applicationPassword) {
      this.basicAuth = applicationPasswordHeader(
        this.config.applicationPassword,
        this.config.endpoint
      );
    }
    this.client = new GraphQLClient(this.config.endpoint, {
      headers: this.config.headers,
      credentials: 'same-origin',
      ...(isBrowser
        ? this.config.fetch && { fetch: this.config.fetch }
        : {
            fetch: redirectSafeFetch(
              // Looked up for every request: frameworks may replace the global fetch later.
              this.config.fetch ?? ((...args) => fetch(...args)),
              Object.keys(config.headers ?? {})
            ),
          }),
    });
  }

  /** Builds a client from a `WpConfig` (as given to `WpConfigProvider`). */
  static fromConfig(config: WpConfig): WpGraphQLClient {
    return new WpGraphQLClient({
      endpoint: config.graphqlUrl || '',
      headers: config.headers,
      refreshUrl: resolveRefreshUrl(config),
      withCredentials: config.withCredentials,
      timeout: config.timeout,
      applicationPassword: config.applicationPassword,
    });
  }

  /** The WPGraphQL endpoint this client sends requests to. */
  get endpoint(): string {
    return this.config.endpoint;
  }

  private assertEndpoint() {
    if (!this.config.endpoint || !getOrigin(this.config.endpoint)) {
      throw new Error('wp-react: GraphQL endpoint is not configured (graphqlUrl).');
    }
  }

  private authHeaders(token?: string | null): Record<string, string> {
    if (this.basicAuth) return { Authorization: this.basicAuth };
    const value = token ?? (this.config.useStoredToken ? getAuthToken() : null);
    return value ? { Authorization: `Bearer ${value}` } : {};
  }

  private get canRefresh(): boolean {
    return (
      !this.basicAuth &&
      !!this.config.useStoredToken &&
      !!this.config.autoRefreshToken &&
      !!this.config.refreshUrl
    );
  }

  private async withRefresh<T>(send: (headers: Record<string, string>) => Promise<T>): Promise<T> {
    this.assertEndpoint();
    const session = getSessionId();
    // WPGraphQL ignores an expired token and answers as for a visitor (no 401), so refresh an
    // expired token before sending it. A failed refresh clears the tokens: send without one.
    const stored = this.config.useStoredToken ? getAuthToken() : null;
    if (stored && this.canRefresh && isTokenExpired(stored)) {
      await refreshAuthToken(this.config.refreshUrl!, {
        withCredentials: this.config.withCredentials,
      }).catch(() => null);
    }
    try {
      // The session ended while refreshing: never send the request as the next user.
      return await send(session === getSessionId() || this.basicAuth ? this.authHeaders() : {});
    } catch (error) {
      if (!this.canRefresh || statusOf(error) !== 401 || session !== getSessionId()) {
        throw error;
      }
      let token: string | null;
      try {
        token = await refreshAuthToken(this.config.refreshUrl!, {
          withCredentials: this.config.withCredentials,
        });
      } catch {
        throw error;
      }
      if (!token) throw error;
      return send(this.authHeaders(token));
    }
  }

  /**
   * Execute a GraphQL query or mutation. On a 401 the token is refreshed and the request
   * retried once.
   */
  request<T = any>(
    document: RequestDocument,
    variables?: Variables,
    options: WpGraphQLRequestOptions = {}
  ): Promise<T> {
    return this.withRefresh((requestHeaders) =>
      this.client.request<T>({
        document,
        variables,
        requestHeaders,
        signal: requestSignal(this.config.timeout!, options.signal),
      })
    );
  }

  /** Execute a raw GraphQL request, returning data, errors, extensions and headers. */
  rawRequest<T = any>(
    query: string,
    variables?: Variables,
    headers?: Record<string, string>
  ): Promise<GraphQLClientResponse<T>> {
    return this.withRefresh((auth) =>
      this.client.rawRequest<T>({
        query,
        variables,
        requestHeaders: { ...auth, ...headers },
        signal: timeoutSignal(this.config.timeout!),
      })
    ) as Promise<GraphQLClientResponse<T>>;
  }
}

/* Singleton for use outside React. */
let clientInstance: WpGraphQLClient | null = null;

export const initializeGraphQLClient = (config: Partial<WpGraphQLConfig> = {}): void => {
  clientInstance = new WpGraphQLClient(config);
};

export const getGraphQLClient = (): WpGraphQLClient => {
  if (!clientInstance) {
    throw new Error('GraphQL client not initialized. Call initializeGraphQLClient() first.');
  }
  return clientInstance;
};
