import { renderHook, act, waitFor } from '@testing-library/react';
import { mockHttp, requests, authHeader } from '../http';
import { useAuth } from '@hooks/useAuth';
import { createWrapper, createTestQueryClient, REST } from '../testUtils';
import {
  clearTokens,
  configureTokenStorage,
  getAuthToken,
  getRefreshToken,
  setAuthToken,
} from '@utils/auth';

const LOGIN = `${REST}/jwt-auth/v1/token`;
const ME = `${REST}/wp/v2/users/me?context=edit`;

beforeEach(() => {
  configureTokenStorage('memory');
  clearTokens();
});

const server = (overrides: Record<string, (req: any) => any> = {}) =>
  mockHttp((req) => {
    if (overrides[req.url]) return overrides[req.url](req);
    if (req.url === LOGIN) {
      return req.data.password === 'right'
        ? { status: 200, data: { token: 'tok', refresh_token: 'ref', user_display_name: 'T' } }
        : {
            status: 403,
            data: { code: 'incorrect_password', message: '<strong>Error:</strong> Wrong.' },
          };
    }
    if (req.url === ME) {
      return authHeader(req) === 'Bearer tok'
        ? { status: 200, data: { id: 7, name: 'Test User', slug: 'test', email: 't@e.st' } }
        : { status: 401, data: {} };
    }
    return { status: 404, data: {} };
  });

test('login stores tokens and loads the real user from /users/me', async () => {
  server();
  const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });

  await act(async () => {
    await result.current.login({ username: 'test', password: 'right' });
  });

  expect(result.current.user).toEqual({
    id: 7,
    name: 'Test User',
    username: 'test',
    email: 't@e.st',
    token: 'tok',
  });
  expect(result.current.isAuthenticated).toBe(true);
  expect(getAuthToken()).toBe('tok');
  expect(getRefreshToken()).toBe('ref');
  // The login request itself must not carry an old token.
  expect(authHeader(requests[0])).toBeUndefined();
  expect(localStorage.length).toBe(0);
});

test('failed login sets a plain-text error and no user', async () => {
  server();
  const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });

  await act(async () => {
    await result.current.login({ username: 'test', password: 'wrong' });
  });

  expect(result.current.user).toBeNull();
  expect(result.current.error).toBe('Error: Wrong.');
  expect(result.current.isLoading).toBe(false);
  expect(getAuthToken()).toBeNull();
});

test('logout clears tokens, user and cached queries', async () => {
  server();
  const queryClient = createTestQueryClient();
  queryClient.setQueryData(['private'], { secret: true });
  const { result } = renderHook(() => useAuth(), { wrapper: createWrapper({}, queryClient) });

  await act(async () => {
    await result.current.login({ username: 'test', password: 'right' });
  });
  act(() => result.current.logout());

  expect(result.current.user).toBeNull();
  expect(getAuthToken()).toBeNull();
  expect(queryClient.getQueryData(['private'])).toBeUndefined();
});

test('restores the session on mount when a token exists', async () => {
  server();
  setAuthToken('tok');
  const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });

  expect(result.current.isLoading).toBe(true);
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.user?.id).toBe(7);
});

test('does not call the API on mount when there is no session', async () => {
  server();
  const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(requests).toHaveLength(0);
  expect(result.current.user).toBeNull();
});

test('user is logged out when tokens are cleared elsewhere (e.g. failed refresh)', async () => {
  server();
  const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
  await act(async () => {
    await result.current.login({ username: 'test', password: 'right' });
  });
  act(() => clearTokens());
  expect(result.current.isAuthenticated).toBe(false);
});

test('useAuth outside the provider throws a helpful error', () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  expect(() => renderHook(() => useAuth())).toThrow(/WpAuthProvider/);
  spy.mockRestore();
});
