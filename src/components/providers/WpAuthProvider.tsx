import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  ReactNode,
} from 'react';
import { QueryClientContext } from '@tanstack/react-query';
import { WpUser } from '@models/user';
import {
  clearTokens,
  getAuthToken,
  getRefreshToken,
  isSignedOut,
  isTokenExpired,
  markSignedOut,
  onAuthTokenChange,
  onSignedOutElsewhere,
  refreshAuthToken,
  resolveRefreshUrl,
  setAuthToken,
  setRefreshToken,
} from '@utils/auth';
import { toPlainText } from '@utils/formatters';
import { useRestClient, useWpConfig } from './WpConfigProvider';

export interface LoginCredentials {
  username: string;
  password: string;
}

export interface AuthContextValue {
  user: WpUser | null;
  error: string | undefined;
  /** True while logging in or while restoring a session on mount. */
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (credentials: LoginCredentials) => Promise<void>;
  /**
   * Logs out in this browser at once. With `logoutUrl` it also tells WordPress, and returns a
   * promise that resolves when that request is done and never rejects.
   */
  logout: () => void | Promise<void>;
  refreshToken: () => Promise<string | null>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

interface WpAuthProviderProps {
  children: ReactNode;
}

interface WpUserMe {
  id: number;
  name?: string;
  slug?: string;
  email?: string;
}

interface JwtLoginResponse {
  token?: unknown;
  refresh_token?: unknown;
  user_id?: unknown;
  user_email?: unknown;
  user_nicename?: unknown;
  user_display_name?: unknown;
  // "JWT Auth" (Useful Team) nests its payload under `data`.
  data?: JwtLoginResponse;
}

const str = (value: unknown): string | undefined =>
  typeof value === 'string' && value ? value : undefined;

export const WpAuthProvider: React.FC<WpAuthProviderProps> = ({ children }) => {
  const config = useWpConfig();
  const client = useRestClient();
  const queryClient = useContext(QueryClientContext);

  const [user, setUser] = useState<WpUser | null>(null);
  const [error, setError] = useState<string | undefined>(undefined);
  const [isLoading, setIsLoading] = useState<boolean>(
    () => !!(getAuthToken() || getRefreshToken() || config.withCredentials)
  );
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Counts logins and logouts: a slower, older one must not overwrite the result of a newer one.
  const version = useRef(0);

  // The logout request still running, if any.
  const pendingLogout = useRef<Promise<void> | null>(null);

  // Whether data in the cache may have been fetched with a token.
  const hadSession = useRef(false);

  /**
   * Drops data the session could see (drafts, private posts, user details). Queries on screen
   * are emptied at once and refetched without the token; `clear()` alone would leave components
   * showing the old data.
   */
  const dropPrivateData = useCallback(() => {
    hadSession.current = false;
    if (!queryClient) return;
    queryClient.getMutationCache().clear();
    void queryClient.resetQueries();
  }, [queryClient]);

  const fetchCurrentUser = useCallback(async (): Promise<WpUser | null> => {
    try {
      const me = await client.get<WpUserMe>('/wp/v2/users/me', { context: 'edit' });
      return {
        id: me.id,
        name: me.name || me.slug || '',
        username: me.slug || '',
        email: me.email || '',
        token: getAuthToken() ?? undefined,
      };
    } catch {
      return null;
    }
  }, [client]);

  // Restore a session on mount (persisted token, refresh token or HttpOnly refresh cookie).
  useEffect(() => {
    if (!(getAuthToken() || getRefreshToken() || (config.withCredentials && !isSignedOut()))) {
      setIsLoading(false);
      return;
    }
    if (getAuthToken()) hadSession.current = true; // also if the user cannot be loaded
    let cancelled = false;
    const started = version.current;
    setIsLoading(true);
    fetchCurrentUser().then((me) => {
      if (cancelled || started !== version.current) return;
      if (me) hadSession.current = true;
      setUser(me);
      setIsLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [fetchCurrentUser, config.withCredentials]);

  // Keep `user` in sync with the token: logged out when tokens are cleared anywhere
  // (failed refresh, logout in another provider), token updated after a refresh.
  useEffect(
    () =>
      onAuthTokenChange((token) => {
        if (token) hadSession.current = true;
        if (!mounted.current) return;
        setUser((current) => {
          if (!token) return null;
          return current ? { ...current, token } : current;
        });
        // The session ended outside `logout()` (failed refresh, another provider).
        if (!token && hadSession.current) dropPrivateData();
      }),
    [dropPrivateData]
  );

  // Logging out means everywhere in this browser: another tab may still show private data.
  useEffect(
    () =>
      onSignedOutElsewhere(() => {
        version.current++;
        clearTokens(); // ends the session through the listener above
        setIsLoading(false);
      }),
    []
  );

  const login = useCallback(
    async ({ username, password }: LoginCredentials) => {
      const attempt = ++version.current;
      const isStale = () => attempt !== version.current;
      setError(undefined);
      setIsLoading(true);
      try {
        // Its answer deletes the refresh cookie: wait, so it cannot delete the new one.
        if (pendingLogout.current) await pendingLogout.current;
        if (isStale()) return;
        const response = await client.post<JwtLoginResponse>(
          config.authUrl || '/jwt-auth/v1/token',
          { username, password },
          { skipAuth: true, skipAuthRefresh: true }
        );
        if (isStale()) return;
        const data = response?.data && str(response.data.token) ? response.data : response;
        const token = str(data?.token);
        if (!token) throw new Error('Login response did not contain a token.');

        // Replace any previous session before storing the new one.
        clearTokens();
        const refresh = str(data.refresh_token);
        if (refresh) setRefreshToken(refresh);
        setAuthToken(token);

        const me = await fetchCurrentUser();
        if (isStale()) return;
        if (!getAuthToken()) throw new Error('The new token was rejected.');
        hadSession.current = true;
        // Refetch what was loaded before login, now with the user's permissions.
        void queryClient?.invalidateQueries();
        if (!mounted.current) return;
        setUser(
          me ?? {
            id: typeof data.user_id === 'number' ? data.user_id : 0,
            name: str(data.user_display_name) || str(data.user_nicename) || username,
            username: str(data.user_nicename) || username,
            email: str(data.user_email) || '',
            token,
          }
        );
      } catch (err: any) {
        if (!mounted.current || isStale()) return;
        // Show WordPress error messages (which may contain markup) as plain text.
        const msg =
          typeof err?.response?.data?.message === 'string'
            ? toPlainText(err.response.data.message)
            : 'Login failed. Please check your credentials.';
        setError(msg);
        setUser(null);
      } finally {
        if (mounted.current && !isStale()) setIsLoading(false);
      }
    },
    [client, config.authUrl, fetchCurrentUser, queryClient]
  );

  /** Asks WordPress to end the session. Never rejects: the user is logged out here anyway. */
  const endServerSession = useCallback(
    async (url: string, token: string | null, refresh: string | null) => {
      try {
        await client.post(url, refresh ? { refresh_token: refresh } : {}, {
          skipAuth: true,
          skipAuthRefresh: true,
          // JWT plugins refuse any request that carries an expired token.
          headers: token && !isTokenExpired(token) ? { Authorization: `Bearer ${token}` } : {},
        });
      } catch (err: any) {
        console.warn(
          `wp-react: logged out in this browser, but WordPress did not confirm it (${err?.message}). ` +
            'The refresh token may stay valid until it expires. Check `logoutUrl`.'
        );
      }
    },
    [client]
  );

  const logout = useCallback((): void | Promise<void> => {
    const token = getAuthToken();
    const refresh = getRefreshToken();
    version.current++;
    hadSession.current = false;
    clearTokens();
    markSignedOut();
    setUser(null);
    setError(undefined);
    setIsLoading(false);
    // Drop cached private data (drafts, user details) so the next user cannot see it.
    dropPrivateData();

    if (!config.logoutUrl) return;
    const done = Promise.all([
      pendingLogout.current,
      endServerSession(config.logoutUrl, token, refresh),
    ]).then(() => {
      if (pendingLogout.current === done) pendingLogout.current = null;
    });
    pendingLogout.current = done;
    return done;
  }, [config.logoutUrl, dropPrivateData, endServerSession]);

  const refreshToken = useCallback(async (): Promise<string | null> => {
    try {
      return await refreshAuthToken(resolveRefreshUrl(config), {
        withCredentials: config.withCredentials,
      });
    } catch {
      void logout();
      return null;
    }
  }, [config, logout]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      error,
      isLoading,
      isAuthenticated: !!user,
      login,
      logout,
      refreshToken,
    }),
    [user, error, isLoading, login, logout, refreshToken]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = (): AuthContextValue => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within a WpAuthProvider');
  }
  return context;
};
