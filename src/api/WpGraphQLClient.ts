import { useMemo } from 'react';
import { ClientError, GraphQLClient, RequestDocument, Variables } from 'graphql-request';
import type { WpConfig } from '@models/config';
import {
  applicationPasswordHeader,
  type ApplicationPassword,
  getAuthToken,
  getOrigin,
  refreshAuthToken,
  resolveRefreshUrl,
} from '@utils/auth';
import { isBrowser } from '@utils/env';
import { getConfig } from '@core/config';
import { useWpConfig } from '@components/providers/WpConfigProvider';

export interface WpGraphQLConfig {
  /** WPGraphQL endpoint, e.g. `https://example.com/graphql`. */
  endpoint: string;
  headers?: Record<string, string>;
  /** Refresh the access token and retry once on 401. Default true. */
  autoRefreshToken?: boolean;
  /** Absolute JWT refresh endpoint. */
  refreshUrl?: string;
  /** Send cookies with requests. */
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
      credentials: this.config.withCredentials ? 'include' : 'same-origin',
      ...(this.config.fetch ? { fetch: this.config.fetch } : {}),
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

  private async withRefresh<T>(send: (headers: Record<string, string>) => Promise<T>): Promise<T> {
    this.assertEndpoint();
    try {
      return await send(this.authHeaders());
    } catch (error) {
      if (
        this.basicAuth ||
        !this.config.useStoredToken ||
        !this.config.autoRefreshToken ||
        statusOf(error) !== 401 ||
        !this.config.refreshUrl
      ) {
        throw error;
      }
      let token: string | null = null;
      try {
        token = await refreshAuthToken(this.config.refreshUrl, {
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
  request<T = any>(document: RequestDocument, variables?: Variables): Promise<T> {
    return this.withRefresh((requestHeaders) =>
      this.client.request<T>({
        document,
        variables,
        requestHeaders,
        signal: timeoutSignal(this.config.timeout!),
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

/** GraphQL client built from the nearest `WpConfigProvider` (falls back to the global config). */
export const useGraphQLClient = (): WpGraphQLClient => {
  const config = useWpConfig();
  return useMemo(() => WpGraphQLClient.fromConfig(config), [config]);
};
