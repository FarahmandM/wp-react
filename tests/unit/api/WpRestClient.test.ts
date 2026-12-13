import { mockHttp, requests, authHeader } from '../../http';
import { WpApiError, WpRestClient } from '@api/WpRestClient';
import {
  clearTokens,
  getAuthToken,
  getRefreshToken,
  setAuthToken,
  setRefreshToken,
} from '@utils/auth';

const REST = 'https://site.test/wp-json';
const REFRESH = `${REST}/jwt-auth/v1/token/refresh`;

const client = () => new WpRestClient({ baseURL: REST });

beforeEach(() => clearTokens());

test('attaches the token to requests for the configured origin', async () => {
  setAuthToken('tok');
  mockHttp(() => ({ status: 200, data: [] }));
  await client().get('/wp/v2/posts');
  expect(requests[0].url).toBe(`${REST}/wp/v2/posts`);
  expect(authHeader(requests[0])).toBe('Bearer tok');
});

test('never sends the token to another origin, even with an absolute URL', async () => {
  setAuthToken('tok');
  mockHttp(() => ({ status: 200, data: {} }));
  const c = new WpRestClient({ baseURL: REST, withCredentials: true });
  await c.get('https://evil.test/steal');
  await c.client.get('https://site.test.evil.test/x', {
    headers: { Authorization: 'Bearer leaked' },
  });
  expect(authHeader(requests[0])).toBeUndefined();
  expect(requests[0].withCredentials).toBe(false);
  expect(authHeader(requests[1])).toBeUndefined();
});

test('trustedOrigins can allow additional origins', async () => {
  setAuthToken('tok');
  mockHttp(() => ({ status: 200, data: {} }));
  await new WpRestClient({ baseURL: REST, trustedOrigins: ['https://api.site.test'] }).get(
    'https://api.site.test/x'
  );
  expect(authHeader(requests[0])).toBe('Bearer tok');
});

test('normalizes a REST URL ending in /wp/v2', async () => {
  mockHttp(() => ({ status: 200, data: [] }));
  await new WpRestClient({ baseURL: `${REST}/wp/v2` }).get('/wp/v2/posts');
  expect(requests[0].url).toBe(`${REST}/wp/v2/posts`);
});

test('on 401: refreshes once against the WordPress origin and retries', async () => {
  setAuthToken('expired');
  setRefreshToken('r1');
  mockHttp((req) => {
    if (req.url === REFRESH) return { status: 200, data: { token: 'fresh' } };
    return authHeader(req) === 'Bearer fresh'
      ? { status: 200, data: { ok: true } }
      : { status: 401, data: { code: 'jwt_auth_invalid_token' } };
  });

  await expect(client().get('/wp/v2/users/me')).resolves.toEqual({ ok: true });
  expect(requests.map((r) => r.url)).toEqual([
    `${REST}/wp/v2/users/me`,
    REFRESH,
    `${REST}/wp/v2/users/me`,
  ]);
  expect(getAuthToken()).toBe('fresh');
});

test('concurrent 401s trigger a single refresh', async () => {
  setAuthToken('expired');
  setRefreshToken('r1');
  mockHttp((req) => {
    if (req.url === REFRESH) return { status: 200, data: { token: 'fresh' } };
    return authHeader(req) === 'Bearer fresh' ? { status: 200, data: 1 } : { status: 401 };
  });
  const c = client();
  await Promise.all([c.get('/a'), c.get('/b'), c.get('/c')]);
  expect(requests.filter((r) => r.url === REFRESH)).toHaveLength(1);
});

test('does not loop when the retried request is still 401', async () => {
  setAuthToken('expired');
  setRefreshToken('r1');
  mockHttp((req) =>
    req.url === REFRESH ? { status: 200, data: { token: 'fresh' } } : { status: 401 }
  );
  await expect(client().get('/wp/v2/users/me')).rejects.toMatchObject({ status: 401 });
  expect(requests).toHaveLength(3);
});

test('failed refresh clears tokens and rejects with the original 401', async () => {
  setAuthToken('expired');
  setRefreshToken('r1');
  mockHttp((req) =>
    req.url === REFRESH ? { status: 403, data: {} } : { status: 401, data: { message: 'nope' } }
  );
  const error: any = await client()
    .get('/wp/v2/users/me')
    .catch((e: any) => e);
  expect(error).toBeInstanceOf(WpApiError);
  expect(error.status).toBe(401);
  expect(getAuthToken()).toBeNull();
  expect(getRefreshToken()).toBeNull();
});

test('skipAuthRefresh and skipAuth are respected', async () => {
  setAuthToken('tok');
  setRefreshToken('r1');
  mockHttp(() => ({ status: 401 }));
  await expect(
    client().post('/jwt-auth/v1/token', {}, { skipAuth: true, skipAuthRefresh: true })
  ).rejects.toMatchObject({ status: 401 });
  expect(requests).toHaveLength(1);
  expect(authHeader(requests[0])).toBeUndefined();
});

test('errors carry the WordPress message, code and status but not the whole body', async () => {
  mockHttp(() => ({
    status: 404,
    data: { code: 'rest_post_invalid_id', message: 'Invalid post ID.', data: { secret: 'x' } },
  }));
  const error: any = await client()
    .get('/wp/v2/posts/999')
    .catch((e: any) => e);
  expect(error).toBeInstanceOf(WpApiError);
  expect(error.message).toBe('Invalid post ID.');
  expect(error.code).toBe('rest_post_invalid_id');
  expect(error.status).toBe(404);
  expect(error.response.status).toBe(404);
  expect(error.message).not.toContain('secret');
});

test('every method wraps errors the same way', async () => {
  mockHttp(() => ({ status: 500, data: {} }));
  const c = client();
  for (const call of [
    () => c.get('/x'),
    () => c.post('/x'),
    () => c.put('/x'),
    () => c.patch('/x'),
    () => c.delete('/x'),
  ]) {
    await expect(call()).rejects.toMatchObject({ name: 'WpApiError', status: 500 });
  }
});

test('defaultParams are merged into GET requests; getWithMeta returns totals', async () => {
  mockHttp(() => ({
    status: 200,
    data: [{ id: 1 }],
    headers: { 'X-WP-Total': '12', 'X-WP-TotalPages': '2' },
  }));
  const c = new WpRestClient({ baseURL: REST, defaultParams: { lang: 'en' } });
  const result = await c.getWithMeta('/wp/v2/posts', { page: 2 });
  expect(requests[0].url).toBe(`${REST}/wp/v2/posts?lang=en&page=2`);
  expect(result).toMatchObject({ data: [{ id: 1 }], total: 12, totalPages: 2 });
});

test('fromConfig trusts the auth and refresh origins', async () => {
  setAuthToken('tok');
  mockHttp(() => ({ status: 200, data: {} }));
  const c = WpRestClient.fromConfig({
    restUrl: REST,
    authUrl: 'https://auth.site.test/token',
  });
  await c.get('https://auth.site.test/x');
  expect(authHeader(requests[0])).toBe('Bearer tok');
});
