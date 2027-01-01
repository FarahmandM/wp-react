import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { authHeader, mockHttp, requests, type Reply } from '../http';
import { createWrapper, REST } from '../testUtils';
import { useAuth } from '@hooks/useAuth';
import type { WpConfig } from '@models/config';
import {
  clearTokens,
  configureTokenStorage,
  getAuthToken,
  setAuthToken,
  setRefreshToken,
} from '@utils/auth';

const LOGOUT = `${REST}/wp-react/v1/logout`;
let warn: jest.SpyInstance;

beforeEach(() => {
  configureTokenStorage('memory');
  clearTokens();
  localStorage.clear();
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

const jwt = (exp: number) => `h.${btoa(JSON.stringify({ exp }))}.s`;
const VALID = jwt(4102444800);

const start = async (
  token: string,
  onLogout: () => Reply | Promise<Reply>,
  config: Partial<WpConfig> = { logoutUrl: '/wp-react/v1/logout', withCredentials: true }
) => {
  mockHttp((req) => {
    if (req.url.endsWith('/logout')) return onLogout();
    if (req.url.endsWith('/token')) return { status: 200, data: { token: 'next' } };
    return { status: 200, data: { id: 7, name: 'A' } };
  });
  setAuthToken(token);
  const { result } = renderHook(() => useAuth(), { wrapper: createWrapper(config) });
  await waitFor(() => expect(result.current.isAuthenticated).toBe(true));
  return result;
};
const logoutRequests = () => requests.filter((r) => r.url.endsWith('/logout'));

/** With `logoutUrl`, `logout()` returns a promise. */
const logout = (auth: { logout: () => void | Promise<void> }) =>
  act(() => auth.logout() as Promise<void>);

test('logout tells WordPress, with cookies, the token and the refresh token', async () => {
  const result = await start(VALID, () => ({ status: 200, data: { success: true } }));
  setRefreshToken('refresh');
  await logout(result.current);
  expect(logoutRequests()).toEqual([
    expect.objectContaining({
      method: 'POST',
      url: LOGOUT,
      withCredentials: true,
      data: { refresh_token: 'refresh' },
    }),
  ]);
  expect(authHeader(logoutRequests()[0])).toBe(`Bearer ${VALID}`);
  expect(getAuthToken()).toBeNull();
  expect(warn).not.toHaveBeenCalled();
});

test('an expired token is not sent', async () => {
  const result = await start(jwt(1), () => ({ status: 200 }));
  await logout(result.current);
  expect(logoutRequests()).toHaveLength(1);
  expect(authHeader(logoutRequests()[0])).toBeUndefined();
});

test('logs out at once, and also when WordPress fails', async () => {
  let answer!: (reply: Reply) => void;
  const result = await start(VALID, () => new Promise<Reply>((r) => (answer = r)));
  let done!: Promise<void>;
  act(() => void (done = result.current.logout() as Promise<void>));
  expect(result.current.isAuthenticated).toBe(false);
  expect(getAuthToken()).toBeNull();
  await waitFor(() => expect(logoutRequests()).toHaveLength(1));
  answer({ status: 500, data: {} });
  await act(() => done); // resolves
  expect(result.current.isAuthenticated).toBe(false);
  expect(logoutRequests()).toHaveLength(1);
  expect(warn).toHaveBeenCalledWith(expect.stringContaining('logoutUrl'));
});

test('a new login waits for the logout, whose answer deletes the cookie', async () => {
  let answer!: (reply: Reply) => void;
  const result = await start(VALID, () => new Promise<Reply>((r) => (answer = r)));
  let login!: Promise<void>;
  act(() => void result.current.logout());
  act(() => void (login = result.current.login({ username: 'a', password: 'b' })));
  await act(async () => void (await new Promise((r) => setTimeout(r, 20))));
  expect(requests.some((r) => r.url.endsWith('/token'))).toBe(false);
  answer({ status: 200 });
  await act(() => login);
  expect(getAuthToken()).toBe('next');
  expect(result.current.isAuthenticated).toBe(true);
});

test('an absolute logoutUrl on another origin gets the token; without logoutUrl nothing is sent', async () => {
  const other = await start(VALID, () => ({ status: 200 }), {
    logoutUrl: 'https://auth.test/logout',
  });
  await logout(other.current);
  expect(authHeader(logoutRequests()[0])).toBe(`Bearer ${VALID}`);

  cleanup(); // the second app must not run next to the first one
  const none = await start(VALID, () => ({ status: 200 }), {});
  act(() => expect(none.current.logout()).toBeUndefined()); // as before `logoutUrl` existed
  expect(logoutRequests()).toHaveLength(0);
});
