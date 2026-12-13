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
  onAuthTokenChange,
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
  logout: () => void;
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
    if (!(getAuthToken() || getRefreshToken() || config.withCredentials)) {
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    setIsLoading(true);
    fetchCurrentUser().then((me) => {
      if (cancelled) return;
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
        if (!mounted.current) return;
        setUser((current) => {
          if (!token) return null;
          return current ? { ...current, token } : current;
        });
      }),
    []
  );

  const login = useCallback(
    async ({ username, password }: LoginCredentials) => {
      setError(undefined);
      setIsLoading(true);
      try {
        const response = await client.post<JwtLoginResponse>(
          config.authUrl || '/jwt-auth/v1/token',
          { username, password },
          { skipAuth: true, skipAuthRefresh: true }
        );
        const data = response?.data && str(response.data.token) ? response.data : response;
        const token = str(data?.token);
        if (!token) throw new Error('Login response did not contain a token.');

        // Replace any previous session before storing the new one.
        clearTokens();
        const refresh = str(data.refresh_token);
        if (refresh) setRefreshToken(refresh);
        setAuthToken(token);

        const me = await fetchCurrentUser();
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
        if (!mounted.current) return;
        // Show WordPress error messages (which may contain markup) as plain text.
        const msg =
          typeof err?.response?.data?.message === 'string'
            ? toPlainText(err.response.data.message)
            : 'Login failed. Please check your credentials.';
        setError(msg);
        setUser(null);
      } finally {
        if (mounted.current) setIsLoading(false);
      }
    },
    [client, config.authUrl, fetchCurrentUser]
  );

  const logout = useCallback(() => {
    clearTokens();
    setUser(null);
    setError(undefined);
    // Drop cached private data (drafts, user details) so the next user cannot see it.
    queryClient?.clear();
  }, [queryClient]);

  const refreshToken = useCallback(async (): Promise<string | null> => {
    try {
      return await refreshAuthToken(resolveRefreshUrl(config), {
        withCredentials: config.withCredentials,
      });
    } catch {
      logout();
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
