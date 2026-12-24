import type { TokenStorage, TokenStorageType } from '@utils/auth';

export interface WpConfig {
  /** WordPress REST root, e.g. `https://example.com/wp-json`. */
  restUrl?: string;
  /** WPGraphQL endpoint, e.g. `https://example.com/graphql`. */
  graphqlUrl?: string;
  /** JWT login endpoint. Defaults to `<restUrl>/jwt-auth/v1/token`. */
  authUrl?: string;
  /**
   * JWT refresh endpoint. Defaults to `<restUrl>/jwt-auth/v1/token/refresh`, or with
   * `withCredentials` (HttpOnly refresh cookie) to the token endpoint (`authUrl`), where the
   * JWT Auth plugin issues new access tokens for the cookie.
   */
  refreshUrl?: string;
  /**
   * Called (POST) by `logout()` so WordPress can revoke the refresh token and delete its HttpOnly
   * cookie, which JavaScript cannot do. Absolute, or relative to the REST root, e.g.
   * `/wp-react/v1/logout`. WordPress has no such endpoint by itself: see the docs for a snippet.
   */
  logoutUrl?: string;
  /** Default React Query stale time in ms. */
  cacheTtl?: number;
  /** Extra headers sent with every REST and GraphQL request. */
  headers?: Record<string, string>;
  /** Log requests (method and URL only, never headers or bodies) to the console. */
  debug?: boolean;
  /** Query parameters merged into every REST GET request. */
  defaultParams?: Record<string, any>;
  /** Request timeout in ms. Default 10000. */
  timeout?: number;
  /**
   * Where tokens are stored. Default `memory` (see `TokenStorageType`).
   * Changing it at runtime moves the current tokens.
   */
  tokenStorage?: TokenStorageType | TokenStorage;
  /**
   * Send cookies with API requests. Enable it when WordPress issues the refresh token as an
   * HttpOnly cookie, which is the recommended production setup.
   */
  withCredentials?: boolean;
  /**
   * Extra origins (e.g. `https://cdn.example.com`) that may receive the access token.
   * The origins of `restUrl`, `graphqlUrl`, `authUrl`, `refreshUrl` and `logoutUrl` are always allowed.
   */
  trustedOrigins?: string[];
  /**
   * **Server-side only.** A WordPress Application Password (Users → Profile → Application
   * Passwords), for build-time, SSR or scripts. Sent as HTTP Basic auth, over https only.
   * Never pass it to `WpConfigProvider` or anything that runs in the browser.
   */
  applicationPassword?: { username: string; password: string };
}
