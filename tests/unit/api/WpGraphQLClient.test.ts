/**
 * @jest-environment node
 */
import { mockHttp, requests } from '../../http';
import { WpGraphQLClient } from '@api/WpGraphQLClient';
import {
  clearTokens,
  getAuthToken,
  resolveRefreshUrl,
  setAuthToken,
  setRefreshToken,
} from '@utils/auth';

const ENDPOINT = 'https://site.test/graphql';
const REFRESH = 'https://site.test/wp-json/jwt-auth/v1/token/refresh';

type Call = { url: string; auth: string | null; body: any };

const fakeFetch = (respond: (call: Call) => { status: number; body: any }) => {
  const calls: Call[] = [];
  const fn = jest.fn(async (url: any, init?: any) => {
    const headers = new Headers(init?.headers);
    const call = {
      url: String(url),
      auth: headers.get('authorization'),
      body: JSON.parse(init.body),
    };
    calls.push(call);
    const { status, body } = respond(call);
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  return { fn: fn as unknown as typeof fetch, calls };
};

beforeEach(() => clearTokens());

test('sends the access token and returns data', async () => {
  setAuthToken('tok');
  const { fn, calls } = fakeFetch(() => ({ status: 200, body: { data: { posts: [] } } }));
  const client = new WpGraphQLClient({ endpoint: ENDPOINT, fetch: fn, useStoredToken: true });
  await expect(client.request('{ posts { id } }')).resolves.toEqual({ posts: [] });
  expect(calls[0].auth).toBe('Bearer tok');
});

test('refreshes on 401 and retries once', async () => {
  setAuthToken('expired');
  setRefreshToken('r1');
  mockHttp(() => ({ status: 200, data: { token: 'fresh' } }));
  const { fn, calls } = fakeFetch((call) =>
    call.auth === 'Bearer fresh'
      ? { status: 200, body: { data: { ok: true } } }
      : { status: 401, body: { errors: [{ message: 'expired' }] } }
  );
  const client = new WpGraphQLClient({
    endpoint: ENDPOINT,
    refreshUrl: REFRESH,
    fetch: fn,
    useStoredToken: true,
  });
  await expect(client.request('{ ok }')).resolves.toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  expect(getAuthToken()).toBe('fresh');
});

test('withCredentials: cookies go to the refresh request, not to GraphQL', async () => {
  // WPGraphQL answers with `Access-Control-Allow-Origin: *`, which browsers refuse for
  // requests with cookies, so GraphQL requests must not include them.
  setAuthToken('expired');
  mockHttp(() => ({ status: 200, data: { success: true, data: { token: 'fresh' } } }));
  const inits: RequestInit[] = [];
  const fn = jest.fn(async (_url: any, init?: any) => {
    inits.push(init);
    const auth = new Headers(init?.headers).get('authorization');
    return new Response(
      JSON.stringify(
        auth === 'Bearer fresh' ? { data: { ok: true } } : { errors: [{ message: 'x' }] }
      ),
      {
        status: auth === 'Bearer fresh' ? 200 : 401,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  });
  const client = new WpGraphQLClient({
    endpoint: ENDPOINT,
    refreshUrl: resolveRefreshUrl({ restUrl: 'https://site.test/wp-json', withCredentials: true }),
    withCredentials: true,
    useStoredToken: true,
    fetch: fn as unknown as typeof fetch,
  });
  await expect(client.request('{ ok }')).resolves.toEqual({ ok: true });
  expect(inits.map((i) => i.credentials)).toEqual(['same-origin', 'same-origin']);
  // The refresh cookie is sent to the token endpoint.
  expect(requests[0].url).toBe('https://site.test/wp-json/jwt-auth/v1/token');
  expect(requests[0].withCredentials).toBe(true);
});

test('does not retry more than once', async () => {
  setAuthToken('expired');
  setRefreshToken('r1');
  mockHttp(() => ({ status: 200, data: { token: 'fresh' } }));
  const { fn, calls } = fakeFetch(() => ({ status: 401, body: { errors: [{ message: 'no' }] } }));
  const client = new WpGraphQLClient({
    endpoint: ENDPOINT,
    refreshUrl: REFRESH,
    fetch: fn,
    useStoredToken: true,
  });
  await expect(client.request('{ ok }')).rejects.toBeTruthy();
  expect(calls).toHaveLength(2);
});

test('fails clearly when no endpoint is configured', async () => {
  const client = WpGraphQLClient.fromConfig({});
  await expect(client.request('{ ok }')).rejects.toThrow(/not configured/);
});

test('on the server, never uses or refreshes the shared stored token by default', async () => {
  setAuthToken('tok');
  setRefreshToken('r1');
  mockHttp(() => ({ status: 200, data: { token: 'fresh' } }));
  const { fn, calls } = fakeFetch(() => ({ status: 401, body: { errors: [{ message: 'no' }] } }));
  const client = new WpGraphQLClient({ endpoint: ENDPOINT, refreshUrl: REFRESH, fetch: fn });
  await expect(client.request('{ ok }')).rejects.toBeTruthy();
  expect(calls).toHaveLength(1);
  expect(calls[0].auth).toBeNull();
  expect(requests).toHaveLength(0);
  expect(getAuthToken()).toBe('tok');
});

test('sends an application password as Basic auth', async () => {
  const { fn, calls } = fakeFetch(() => ({ status: 200, body: { data: { ok: true } } }));
  const client = new WpGraphQLClient({
    endpoint: ENDPOINT,
    fetch: fn,
    applicationPassword: { username: 'bot', password: 'abcd efgh' },
  });
  await client.request('{ ok }');
  expect(calls[0].auth).toBe(`Basic ${Buffer.from('bot:abcdefgh').toString('base64')}`);
});

const jwt = (exp: number) => `h.${Buffer.from(JSON.stringify({ exp })).toString('base64url')}.sig`;

test('refreshes an expired JWT before sending, as WPGraphQL ignores it without a 401', async () => {
  setAuthToken(jwt(Math.floor(Date.now() / 1000) - 60));
  setRefreshToken('r1');
  mockHttp(() => ({ status: 200, data: { token: 'fresh' } }));
  const { fn, calls } = fakeFetch((call) => ({
    status: 200,
    body: { data: { viewer: call.auth === 'Bearer fresh' ? 'admin' : null } },
  }));
  const client = new WpGraphQLClient({
    endpoint: ENDPOINT,
    refreshUrl: REFRESH,
    fetch: fn,
    useStoredToken: true,
  });
  await expect(client.request('{ viewer }')).resolves.toEqual({ viewer: 'admin' });
  expect(calls).toHaveLength(1);
  expect(requests).toHaveLength(1);

  // A valid token is sent as it is.
  const valid = jwt(Math.floor(Date.now() / 1000) + 3600);
  setAuthToken(valid);
  await client.request('{ viewer }');
  expect(calls[1].auth).toBe(`Bearer ${valid}`);
  expect(requests).toHaveLength(1);
});
