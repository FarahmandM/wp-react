import axios from 'axios';
import { isBrowser } from '@utils/env';

const TOKEN_KEY = 'wp_jwt';
const REFRESH_TOKEN_KEY = 'wp_refresh_token';
/** Not a secret: only remembers that the user logged out (see `markSignedOut`). */
const SIGNED_OUT_KEY = 'wp_react_signed_out';

/**
 * Where tokens are kept.
 *
 * - `memory` (default): tokens live only in this JavaScript context. They cannot be read
 *   back from storage by an injected script and disappear on reload. Use it together with
 *   an HttpOnly refresh cookie (`withCredentials: true`) to keep sessions across reloads.
 * - `session`: `sessionStorage`. Survives reloads in the same tab; readable by any script
 *   running on the page.
 * - `local`: `localStorage`. Survives browser restarts; readable by any script running on
 *   the page. Only use it if you accept that an XSS bug means a stolen session.
 */
export type TokenStorageType = 'memory' | 'session' | 'local';

export interface TokenStorage {
  get(key: string): string | null;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export const createMemoryTokenStorage = (): TokenStorage => {
  const values = new Map<string, string>();
  return {
    get: (key) => values.get(key) ?? null,
    set: (key, value) => void values.set(key, value),
    remove: (key) => void values.delete(key),
  };
};

const createWebTokenStorage = (kind: 'session' | 'local'): TokenStorage => {
  const store = (): Storage | null => {
    if (!isBrowser) return null;
    try {
      return kind === 'local' ? window.localStorage : window.sessionStorage;
    } catch {
      // Storage can throw (e.g. disabled cookies, sandboxed iframes).
      return null;
    }
  };
  return {
    get: (key) => store()?.getItem(key) ?? null,
    set: (key, value) => store()?.setItem(key, value),
    remove: (key) => store()?.removeItem(key),
  };
};

let storage: TokenStorage = createMemoryTokenStorage();
let storageType: TokenStorageType | TokenStorage = 'memory';

/**
 * Choose where tokens are kept. Call once, before rendering, or pass `tokenStorage`
 * in the provider config. A custom `TokenStorage` object is also accepted.
 */
export const configureTokenStorage = (type: TokenStorageType | TokenStorage): void => {
  if (type === storageType) return;
  storageType = type;
  const next =
    typeof type === 'object'
      ? type
      : type === 'memory'
        ? createMemoryTokenStorage()
        : createWebTokenStorage(type);

  // Move existing tokens so switching storage does not log the user out.
  const token = storage.get(TOKEN_KEY);
  const refresh = storage.get(REFRESH_TOKEN_KEY);
  storage.remove(TOKEN_KEY);
  storage.remove(REFRESH_TOKEN_KEY);
  storage = next;
  if (token) storage.set(TOKEN_KEY, token);
  if (refresh) storage.set(REFRESH_TOKEN_KEY, refresh);
};

type TokenListener = (token: string | null) => void;
const listeners = new Set<TokenListener>();

/** Subscribe to access-token changes (login, refresh, logout, failed refresh). */
export const onAuthTokenChange = (listener: TokenListener): (() => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};

const notify = (token: string | null) => listeners.forEach((listener) => listener(token));

/** Changes whenever a session ends, so work started in it can tell that it is over. */
let sessionId = 0;
export const getSessionId = (): number => sessionId;

let signedOut = false;

const signedOutStore = (): Storage | null => {
  if (!isBrowser) return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

/**
 * Remembers, also across reloads, that the user logged out. JavaScript cannot delete an HttpOnly
 * refresh cookie, so without this the next 401 or page load would log the user in again.
 * Ends when a new access token is stored.
 */
export const markSignedOut = (): void => {
  signedOut = true;
  try {
    signedOutStore()?.setItem(SIGNED_OUT_KEY, '1');
  } catch {
    /* storage full or unavailable: remembered until reload only */
  }
};

export const isSignedOut = (): boolean => {
  try {
    const store = signedOutStore();
    if (store) return signedOut || store.getItem(SIGNED_OUT_KEY) !== null;
  } catch {
    /* storage unavailable */
  }
  return signedOut;
};

/** Calls `listener` when the user logs out in another tab of this browser. */
export const onSignedOutElsewhere = (listener: () => void): (() => void) => {
  if (!isBrowser) return () => undefined;
  const onStorage = (event: StorageEvent) => {
    // A newer login may have replaced the logout by the time the event arrives.
    if (event.key === SIGNED_OUT_KEY && event.newValue !== null && isSignedOut()) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
};

const clearSignedOut = () => {
  signedOut = false;
  try {
    signedOutStore()?.removeItem(SIGNED_OUT_KEY);
  } catch {
    /* storage unavailable */
  }
};

export const getAuthToken = (): string | null => storage.get(TOKEN_KEY);

export const setAuthToken = (token: string): void => {
  clearSignedOut();
  storage.set(TOKEN_KEY, token);
  notify(token);
};

export const getRefreshToken = (): string | null => storage.get(REFRESH_TOKEN_KEY);

export const setRefreshToken = (token: string): void => {
  storage.set(REFRESH_TOKEN_KEY, token);
};

export const clearTokens = (): void => {
  sessionId++;
  pendingRefreshes.clear(); // the next session must not wait for (or share) this one's refresh
  storage.remove(TOKEN_KEY);
  storage.remove(REFRESH_TOKEN_KEY);
  // Remove tokens written to localStorage by wp-react <= 1.0.x.
  if (isBrowser) {
    try {
      window.localStorage.removeItem(TOKEN_KEY);
      window.localStorage.removeItem(REFRESH_TOKEN_KEY);
    } catch {
      /* storage unavailable */
    }
  }
  notify(null);
};

export interface RefreshOptions {
  /** Send cookies with the refresh request (for HttpOnly refresh-token cookies). */
  withCredentials?: boolean;
  timeout?: number;
  /**
   * Use the refresh cookie even though the user logged out before, e.g. after a login outside
   * wp-react (single sign-on) that set a new cookie. Default false.
   */
  force?: boolean;
}

const pendingRefreshes = new Map<string, Promise<string | null>>();

/**
 * True if `token` is a JWT whose `exp` time has passed (or passes within `marginSeconds`).
 * The signature is not checked: this only avoids sending a token WordPress will reject.
 * Tokens that are not JWTs, or have no `exp`, never count as expired.
 */
export const isTokenExpired = (token: string, marginSeconds = 10): boolean => {
  const payload = token.split('.')[1];
  if (!payload) return false;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const json =
      typeof atob === 'function'
        ? atob(base64)
        : (globalThis as any).Buffer.from(base64, 'base64').toString('binary');
    const exp: unknown = JSON.parse(json)?.exp;
    return typeof exp === 'number' && exp * 1000 <= Date.now() + marginSeconds * 1000;
  } catch {
    return false;
  }
};

/**
 * Exchange the refresh token for a new access token.
 *
 * Concurrent calls share one request. `refreshUrl` must be the absolute URL of the
 * WordPress refresh endpoint. Returns `null` if there is nothing to refresh with.
 * On failure the tokens are cleared and the error is re-thrown. If the session ends meanwhile
 * (logout, another login), the answer is ignored and the current tokens are left alone.
 */
export const refreshAuthToken = (
  refreshUrl: string,
  options: RefreshOptions = {}
): Promise<string | null> => {
  const pending = pendingRefreshes.get(refreshUrl);
  if (pending) return pending;

  const run = async (): Promise<string | null> => {
    const session = sessionId;
    const refreshToken = getRefreshToken();
    if (!refreshToken && (!options.withCredentials || (isSignedOut() && !options.force))) {
      return null;
    }
    if (!isAbsoluteHttpUrl(refreshUrl)) {
      throw new Error(
        `wp-react: refresh URL must be an absolute http(s) URL, got "${refreshUrl}". ` +
          'Set `refreshUrl` or `restUrl` in the config.'
      );
    }

    try {
      const response = await axios.post(
        refreshUrl,
        refreshToken ? { refresh_token: refreshToken } : {},
        {
          withCredentials: !!options.withCredentials,
          timeout: options.timeout ?? 10000,
        }
      );
      if (session !== sessionId) return null;
      const token: unknown = response.data?.token ?? response.data?.data?.token;
      const nextRefresh: unknown = response.data?.refresh_token;
      if (typeof token !== 'string' || !token) {
        throw new Error('wp-react: refresh response did not contain a token');
      }
      if (typeof nextRefresh === 'string' && nextRefresh) setRefreshToken(nextRefresh);
      setAuthToken(token);
      return token;
    } catch (error) {
      if (session === sessionId) clearTokens();
      throw error;
    }
  };

  const promise = run().finally(() => {
    if (pendingRefreshes.get(refreshUrl) === promise) pendingRefreshes.delete(refreshUrl);
  });
  pendingRefreshes.set(refreshUrl, promise);
  return promise;
};

/* -------------------------------------------------------------------------- */
/* URL helpers                                                                */
/* -------------------------------------------------------------------------- */

const pageBase = (): string =>
  isBrowser && window.location?.href ? window.location.href : 'http://localhost/';

export const isAbsoluteHttpUrl = (url: string): boolean => {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:';
  } catch {
    return false;
  }
};

/** Origin of `url`, resolved against the current page; `null` if it is not http(s). */
export const getOrigin = (url: string): string | null => {
  try {
    const parsed = new URL(url, pageBase());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.origin : null;
  } catch {
    return null;
  }
};

/** True if both URLs resolve to the same http(s) origin. */
export const isSameOrigin = (url: string, reference: string): boolean => {
  const a = getOrigin(url);
  return a !== null && a === getOrigin(reference);
};

// Loops instead of /\/+$/: that regex backtracks quadratically on long runs of '/'.
const trimTrailingSlashes = (value: string): string => {
  let end = value.length;
  while (end > 0 && value.charCodeAt(end - 1) === 47 /* / */) end--;
  return value.slice(0, end);
};

const trimLeadingSlashes = (value: string): string => {
  let start = 0;
  while (start < value.length && value.charCodeAt(start) === 47 /* / */) start++;
  return value.slice(start);
};

/** Joins a base URL and a path with exactly one slash between them. */
export const joinUrl = (base: string, path: string): string =>
  `${trimTrailingSlashes(base)}/${trimLeadingSlashes(path)}`;

/**
 * The WordPress REST root (`https://site/wp-json`) for a configured REST URL.
 * Accepts both `.../wp-json` and the older `.../wp-json/wp/v2` form.
 */
export const getRestRoot = (restUrl: string): string => {
  const trimmed = trimTrailingSlashes(restUrl);
  return trimmed.endsWith('/wp/v2') ? trimmed.slice(0, -'/wp/v2'.length) : trimmed;
};

/**
 * Resolves the refresh endpoint: the explicit `refreshUrl`; else, with `withCredentials`
 * (HttpOnly refresh cookie), the token endpoint (`authUrl` or `<rest root>/jwt-auth/v1/token`);
 * else `<rest root>/jwt-auth/v1/token/refresh`.
 *
 * With a refresh cookie, WordPress JWT plugins issue a new access token from the token endpoint
 * (e.g. the JWT Auth plugin, whose `/token/refresh` only renews the cookie and returns no token).
 */
export const resolveRefreshUrl = (config: {
  refreshUrl?: string;
  restUrl?: string;
  authUrl?: string;
  withCredentials?: boolean;
}): string => {
  if (config.refreshUrl) return config.refreshUrl;
  const root = config.restUrl ? getRestRoot(config.restUrl) : '';
  if (config.withCredentials) {
    if (config.authUrl && isAbsoluteHttpUrl(config.authUrl)) return config.authUrl;
    if (!root) return '';
    return joinUrl(root, config.authUrl || '/jwt-auth/v1/token');
  }
  return root ? joinUrl(root, '/jwt-auth/v1/token/refresh') : '';
};

/* -------------------------------------------------------------------------- */
/* Application Passwords (server-side only)                                   */
/* -------------------------------------------------------------------------- */

export interface ApplicationPassword {
  username: string;
  password: string;
}

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

const toBase64 = (value: string): string => {
  const bytes = new TextEncoder().encode(value);
  let binary = '';
  bytes.forEach((b) => (binary += String.fromCharCode(b)));
  return btoa(binary);
};

/** True if credentials can be sent to `url` without travelling the network unencrypted. */
export const isSecureUrl = (url: string): boolean => {
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' || LOCAL_HOSTS.has(hostname);
  } catch {
    return false;
  }
};

/**
 * Builds the `Authorization: Basic …` header for a WordPress Application Password.
 *
 * Refuses to run in a browser (the password would be shipped to every visitor) and refuses
 * plain http except for localhost (the password would travel unencrypted).
 */
export const applicationPasswordHeader = (
  credentials: ApplicationPassword,
  targetUrl: string
): string => {
  if (isBrowser) {
    throw new Error(
      'wp-react: applicationPassword must only be used on the server (SSR, build scripts). ' +
        'In the browser it would be visible to every visitor.'
    );
  }
  if (!credentials?.username || !credentials?.password) {
    throw new Error('wp-react: applicationPassword needs both username and password.');
  }
  if (!isAbsoluteHttpUrl(targetUrl)) {
    throw new Error('wp-react: applicationPassword needs an absolute restUrl/graphqlUrl.');
  }
  if (!isSecureUrl(targetUrl)) {
    throw new Error('wp-react: applicationPassword is only sent over https (or to localhost).');
  }
  // WordPress shows application passwords with spaces; it accepts them either way.
  return `Basic ${toBase64(`${credentials.username}:${credentials.password.replace(/ /g, '')}`)}`;
};
