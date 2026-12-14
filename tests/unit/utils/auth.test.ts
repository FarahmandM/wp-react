import '../../http';
import { mockHttp, requests } from '../../http';
import {
  clearTokens,
  configureTokenStorage,
  getAuthToken,
  getRefreshToken,
  getRestRoot,
  isSameOrigin,
  joinUrl,
  onAuthTokenChange,
  refreshAuthToken,
  resolveRefreshUrl,
  isTokenExpired,
  setAuthToken,
  setRefreshToken,
} from '@utils/auth';

const REFRESH = 'https://site.test/wp-json/jwt-auth/v1/token/refresh';

beforeEach(() => {
  configureTokenStorage('memory');
  clearTokens();
  localStorage.clear();
  sessionStorage.clear();
});

describe('token storage', () => {
  test('defaults to memory: nothing is written to web storage', () => {
    setAuthToken('access');
    setRefreshToken('refresh');
    expect(getAuthToken()).toBe('access');
    expect(getRefreshToken()).toBe('refresh');
    expect(localStorage.length).toBe(0);
    expect(sessionStorage.length).toBe(0);
  });

  test('switching storage moves existing tokens', () => {
    setAuthToken('access');
    configureTokenStorage('session');
    expect(sessionStorage.getItem('wp_jwt')).toBe('access');
    configureTokenStorage('memory');
    expect(sessionStorage.getItem('wp_jwt')).toBeNull();
    expect(getAuthToken()).toBe('access');
  });

  test('clearTokens also removes tokens left in localStorage by older versions', () => {
    localStorage.setItem('wp_jwt', 'old');
    localStorage.setItem('wp_refresh_token', 'old-refresh');
    clearTokens();
    expect(localStorage.getItem('wp_jwt')).toBeNull();
    expect(localStorage.getItem('wp_refresh_token')).toBeNull();
  });

  test('accepts a custom storage', () => {
    const map = new Map<string, string>();
    configureTokenStorage({
      get: (k) => map.get(k) ?? null,
      set: (k, v) => void map.set(k, v),
      remove: (k) => void map.delete(k),
    });
    setAuthToken('x');
    expect(map.get('wp_jwt')).toBe('x');
  });

  test('notifies listeners on change', () => {
    const seen: (string | null)[] = [];
    const off = onAuthTokenChange((t) => seen.push(t));
    setAuthToken('a');
    clearTokens();
    off();
    setAuthToken('b');
    expect(seen).toEqual(['a', null]);
  });
});

describe('refreshAuthToken', () => {
  test('returns null without a refresh token (and makes no request)', async () => {
    mockHttp(() => ({ status: 200, data: { token: 'x' } }));
    await expect(refreshAuthToken(REFRESH)).resolves.toBeNull();
    expect(requests).toHaveLength(0);
  });

  test('stores the new tokens', async () => {
    setRefreshToken('r1');
    mockHttp(() => ({ status: 200, data: { token: 'new', refresh_token: 'r2' } }));
    await expect(refreshAuthToken(REFRESH)).resolves.toBe('new');
    expect(requests[0].url).toBe(REFRESH);
    expect(requests[0].data).toEqual({ refresh_token: 'r1' });
    expect(getAuthToken()).toBe('new');
    expect(getRefreshToken()).toBe('r2');
  });

  test('supports the nested { data: { token } } response shape', async () => {
    setRefreshToken('r1');
    mockHttp(() => ({ status: 200, data: { success: true, data: { token: 'nested' } } }));
    await expect(refreshAuthToken(REFRESH)).resolves.toBe('nested');
  });

  test('concurrent calls share one request', async () => {
    setRefreshToken('r1');
    mockHttp(() => ({ status: 200, data: { token: 'new' } }));
    const results = await Promise.all([
      refreshAuthToken(REFRESH),
      refreshAuthToken(REFRESH),
      refreshAuthToken(REFRESH),
    ]);
    expect(results).toEqual(['new', 'new', 'new']);
    expect(requests).toHaveLength(1);
  });

  test('clears tokens and rethrows on failure', async () => {
    setAuthToken('old');
    setRefreshToken('r1');
    mockHttp(() => ({ status: 403, data: { code: 'invalid_refresh' } }));
    await expect(refreshAuthToken(REFRESH)).rejects.toBeTruthy();
    expect(getAuthToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  test('rejects a relative refresh URL instead of posting to the page origin', async () => {
    setRefreshToken('r1');
    mockHttp(() => ({ status: 200, data: { token: 'x' } }));
    await expect(refreshAuthToken('/jwt-auth/v1/token/refresh')).rejects.toThrow(/absolute/);
    expect(requests).toHaveLength(0);
  });

  test('cookie mode sends credentials without a stored refresh token', async () => {
    mockHttp(() => ({ status: 200, data: { token: 'from-cookie' } }));
    await expect(refreshAuthToken(REFRESH, { withCredentials: true })).resolves.toBe('from-cookie');
    expect(requests[0].withCredentials).toBe(true);
  });
});

describe('URL helpers', () => {
  test('getRestRoot accepts both REST URL forms', () => {
    expect(getRestRoot('https://s.test/wp-json')).toBe('https://s.test/wp-json');
    expect(getRestRoot('https://s.test/wp-json/')).toBe('https://s.test/wp-json');
    expect(getRestRoot('https://s.test/wp-json/wp/v2')).toBe('https://s.test/wp-json');
  });

  test('resolveRefreshUrl', () => {
    expect(resolveRefreshUrl({ refreshUrl: 'https://a.test/r' })).toBe('https://a.test/r');
    expect(resolveRefreshUrl({ restUrl: 'https://s.test/wp-json/wp/v2' })).toBe(
      'https://s.test/wp-json/jwt-auth/v1/token/refresh'
    );
    expect(resolveRefreshUrl({})).toBe('');
  });

  test('resolveRefreshUrl uses the token endpoint with a refresh cookie (withCredentials)', () => {
    const rest = 'https://s.test/wp-json';
    expect(resolveRefreshUrl({ restUrl: rest, withCredentials: true })).toBe(
      'https://s.test/wp-json/jwt-auth/v1/token'
    );
    expect(
      resolveRefreshUrl({ restUrl: rest, withCredentials: true, authUrl: 'https://a.test/token' })
    ).toBe('https://a.test/token');
    expect(
      resolveRefreshUrl({ restUrl: rest, withCredentials: true, authUrl: '/custom/v1/token' })
    ).toBe('https://s.test/wp-json/custom/v1/token');
    expect(
      resolveRefreshUrl({ restUrl: rest, withCredentials: true, refreshUrl: 'https://r.test/x' })
    ).toBe('https://r.test/x');
    expect(resolveRefreshUrl({ withCredentials: true })).toBe('');
  });

  test('isSameOrigin / joinUrl', () => {
    expect(isSameOrigin('https://a.test/x', 'https://a.test/y')).toBe(true);
    expect(isSameOrigin('https://a.test.evil.com/x', 'https://a.test')).toBe(false);
    expect(isSameOrigin('javascript:alert(1)', 'https://a.test')).toBe(false);
    expect(joinUrl('https://a.test/', '/b')).toBe('https://a.test/b');
  });
});

describe('slash trimming (no polynomial regex)', () => {
  test('handles long runs of slashes in linear time', () => {
    const evil = 'https://s.test' + '/'.repeat(100000) + 'x';
    const started = Date.now();
    expect(getRestRoot(evil)).toBe(evil);
    expect(joinUrl(evil, '/'.repeat(100000) + 'y')).toBe(`${evil}/y`);
    expect(getRestRoot('https://s.test/wp-json' + '/'.repeat(100000))).toBe(
      'https://s.test/wp-json'
    );
    expect(Date.now() - started).toBeLessThan(500);
  });

  test('getRestRoot strips a trailing /wp/v2 followed by slashes', () => {
    expect(getRestRoot('https://s.test/wp-json/wp/v2///')).toBe('https://s.test/wp-json');
    expect(getRestRoot('/')).toBe('');
  });
});

test('isTokenExpired reads the JWT exp claim', () => {
  const jwt = (payload: object) =>
    `h.${Buffer.from(JSON.stringify(payload)).toString('base64url')}.s`;
  const now = Math.floor(Date.now() / 1000);
  expect(isTokenExpired(jwt({ exp: now - 1 }))).toBe(true);
  expect(isTokenExpired(jwt({ exp: now + 5 }))).toBe(true); // within the 10 s margin
  expect(isTokenExpired(jwt({ exp: now + 3600 }))).toBe(false);
  expect(isTokenExpired(jwt({ iat: now }))).toBe(false);
  expect(isTokenExpired('not-a-jwt')).toBe(false);
  expect(isTokenExpired('a.%%%.b')).toBe(false);
});
