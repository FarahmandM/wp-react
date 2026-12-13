/**
 * @jest-environment node
 */
import { mockHttp } from '../../http';
import { WpGraphQLClient } from '@api/WpGraphQLClient';
import { clearTokens, getAuthToken, setAuthToken, setRefreshToken } from '@utils/auth';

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
  const client = new WpGraphQLClient({ endpoint: ENDPOINT, fetch: fn });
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
  const client = new WpGraphQLClient({ endpoint: ENDPOINT, refreshUrl: REFRESH, fetch: fn });
  await expect(client.request('{ ok }')).resolves.toEqual({ ok: true });
  expect(calls).toHaveLength(2);
  expect(getAuthToken()).toBe('fresh');
});

test('does not retry more than once', async () => {
  setAuthToken('expired');
  setRefreshToken('r1');
  mockHttp(() => ({ status: 200, data: { token: 'fresh' } }));
  const { fn, calls } = fakeFetch(() => ({ status: 401, body: { errors: [{ message: 'no' }] } }));
  const client = new WpGraphQLClient({ endpoint: ENDPOINT, refreshUrl: REFRESH, fetch: fn });
  await expect(client.request('{ ok }')).rejects.toBeTruthy();
  expect(calls).toHaveLength(2);
});

test('fails clearly when no endpoint is configured', async () => {
  const client = WpGraphQLClient.fromConfig({});
  await expect(client.request('{ ok }')).rejects.toThrow(/not configured/);
});
