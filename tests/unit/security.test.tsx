import React from 'react';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { useQuery } from '@tanstack/react-query';
import { authHeader, mockHttp, requests, type Reply } from '../http';
import { createTestQueryClient, createWrapper, REST } from '../testUtils';
import { useAuth } from '@hooks/useAuth';
import { useRestClient } from '@components/providers/WpConfigProvider';
import { WpBlocks } from '@components/WpBlocks';
import { WpRestClient } from '@api/WpRestClient';
import { WpGraphQLClient } from '@api/WpGraphQLClient';
import { sanitizeHtml } from '@utils/sanitize';
import { parseBlocks } from '@utils/blocks';
import { decodeEntities } from '@utils/entities';
import {
  clearTokens,
  configureTokenStorage,
  getAuthToken,
  getRefreshToken,
  isSignedOut,
  markSignedOut,
  refreshAuthToken,
  setAuthToken,
  setRefreshToken,
} from '@utils/auth';

const LOGIN = `${REST}/jwt-auth/v1/token`;
const REFRESH = `${REST}/jwt-auth/v1/token/refresh`;
const ME = `${REST}/wp/v2/users/me?context=edit`;

/** A reply the test sends when it wants to. */
const deferred = () => {
  let resolve!: (reply: Reply) => void;
  const promise = new Promise<Reply>((r) => (resolve = r));
  return { promise, resolve };
};
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 20))));

beforeEach(() => {
  configureTokenStorage('memory');
  setAuthToken('reset'); // forget a logout from an earlier test
  clearTokens();
  localStorage.clear();
});

describe('a refresh that finishes after the session ended', () => {
  test('does not bring the session back after logout', async () => {
    const reply = deferred();
    mockHttp(() => reply.promise);
    setAuthToken('old');
    setRefreshToken('r1');
    const refresh = refreshAuthToken(REFRESH).catch(() => null);
    await flush();
    clearTokens(); // logout
    reply.resolve({ status: 200, data: { token: 'new', refresh_token: 'r2' } });
    expect(await refresh).toBeNull();
    expect(getAuthToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
  });

  test.each([
    ['succeeds', { status: 200, data: { token: 'alice-2', refresh_token: 'alice-r2' } }],
    ['fails', { status: 401, data: {} }],
  ])('does not touch the next user’s session when it %s', async (_name, answer) => {
    const reply = deferred();
    mockHttp(() => reply.promise);
    setAuthToken('alice');
    setRefreshToken('alice-r');
    const refresh = refreshAuthToken(REFRESH).catch(() => null);
    await flush();
    clearTokens();
    setRefreshToken('bob-r');
    setAuthToken('bob');
    reply.resolve(answer);
    await refresh;
    expect(getAuthToken()).toBe('bob');
    expect(getRefreshToken()).toBe('bob-r');
  });
});

test('a request that got a 401 is not repeated with the next user’s token', async () => {
  const first = deferred();
  mockHttp((req) => {
    if (req.url === REFRESH) return { status: 200, data: { token: 'bob-2' } };
    return authHeader(req) === 'Bearer alice' ? first.promise : { status: 200, data: 'done' };
  });
  setAuthToken('alice');
  setRefreshToken('alice-r');
  const client = new WpRestClient({ baseURL: REST });
  const request = client.post('/wp/v2/posts', { title: 'by Alice' }).catch((e) => e);
  await flush();
  clearTokens();
  setRefreshToken('bob-r');
  setAuthToken('bob');
  first.resolve({ status: 401, data: {} });
  expect(await request).toMatchObject({ status: 401 });
  expect(requests.filter((r) => r.url.endsWith('/posts'))).toHaveLength(1);
});

test('a GraphQL request is not sent as the next user when the session ends during its refresh', async () => {
  const reply = deferred();
  mockHttp(() => reply.promise);
  const expired = `h.${btoa(JSON.stringify({ exp: 1 }))}.s`;
  setAuthToken(expired);
  setRefreshToken('alice-r');
  const auth: Array<string | null> = [];
  const client = new WpGraphQLClient({
    endpoint: 'https://test.wp.site/graphql',
    refreshUrl: REFRESH,
    fetch: (async (_url: unknown, init: RequestInit) => {
      auth.push(new Headers(init.headers).get('authorization'));
      return {
        ok: true,
        status: 200,
        headers: new Headers({ 'content-type': 'application/json' }),
        text: async () => '{"data":{"ok":true}}',
        json: async () => ({ data: { ok: true } }),
      };
    }) as unknown as typeof fetch,
  });
  const request = client.request('mutation { x }');
  await flush();
  clearTokens();
  setAuthToken('bob');
  reply.resolve({ status: 200, data: { token: 'alice-2' } });
  await request;
  expect(auth).toEqual([null]);
  expect(getAuthToken()).toBe('bob');
});

describe('logout during a login or a session check', () => {
  test('while the login request is running: stays logged out', async () => {
    const reply = deferred();
    mockHttp((req) => (req.url === LOGIN ? reply.promise : { status: 200, data: { id: 7 } }));
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    let login!: Promise<void>;
    act(() => void (login = result.current.login({ username: 'a', password: 'b' })));
    await flush();
    act(() => result.current.logout());
    reply.resolve({ status: 200, data: { token: 'tok', refresh_token: 'ref' } });
    await act(() => login);
    expect(getAuthToken()).toBeNull();
    expect(getRefreshToken()).toBeNull();
    expect(result.current.isAuthenticated).toBe(false);
    expect(result.current.isLoading).toBe(false);
  });

  test('while the user is being loaded: stays logged out', async () => {
    const me = deferred();
    mockHttp((req) => (req.url === ME ? me.promise : { status: 200, data: { token: 'tok' } }));
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    let login!: Promise<void>;
    act(() => void (login = result.current.login({ username: 'a', password: 'b' })));
    await flush();
    act(() => result.current.logout());
    me.resolve({ status: 200, data: { id: 7, name: 'A' } });
    await act(() => login);
    expect(result.current.user).toBeNull();
  });

  test('while a stored session is being restored: stays logged out', async () => {
    const me = deferred();
    mockHttp(() => me.promise);
    setAuthToken('tok');
    const { result } = renderHook(() => useAuth(), { wrapper: createWrapper() });
    await flush();
    act(() => result.current.logout());
    me.resolve({ status: 200, data: { id: 7, name: 'A' } });
    await flush();
    expect(result.current.user).toBeNull();
    expect(result.current.isLoading).toBe(false);
  });
});

test('a private response that arrives after logout is not put in the cache', async () => {
  const drafts = deferred();
  mockHttp((req) =>
    req.url.endsWith('/drafts')
      ? authHeader(req)
        ? drafts.promise
        : { status: 200, data: [] }
      : { status: 200, data: { id: 7 } }
  );
  setAuthToken('tok');
  const queryClient = createTestQueryClient();
  const { result } = renderHook(
    () => {
      const client = useRestClient();
      return {
        auth: useAuth(),
        drafts: useQuery({ queryKey: ['drafts'], queryFn: () => client.get<string[]>('/drafts') }),
      };
    },
    { wrapper: createWrapper({}, queryClient) }
  );
  await waitFor(() => expect(result.current.auth.isAuthenticated).toBe(true));
  act(() => result.current.auth.logout());
  drafts.resolve({ status: 200, data: ['secret'] });
  await flush();
  expect(result.current.drafts.data).toEqual([]);
});

describe('logout with an HttpOnly refresh cookie (withCredentials)', () => {
  // The cookie cannot be deleted by JavaScript, so the server keeps accepting it.
  const cookieServer = () =>
    mockHttp((req) => {
      if (req.url === LOGIN) return { status: 200, data: { data: { token: 'tok' } } };
      return authHeader(req)
        ? { status: 200, data: { id: 7, name: 'A' } }
        : { status: 401, data: {} };
    });

  test('a 401 after logout does not log the user in again, nor does a reload', async () => {
    cookieServer();
    const wrapper = createWrapper({ withCredentials: true });
    const useSession = () => ({ auth: useAuth(), client: useRestClient() });
    const page = renderHook(useSession, { wrapper });
    await waitFor(() => expect(page.result.current.auth.isAuthenticated).toBe(true));

    act(() => page.result.current.auth.logout());
    await act(async () => void (await page.result.current.client.get('/private').catch(() => 0)));
    expect(getAuthToken()).toBeNull();
    page.unmount();

    const reloaded = renderHook(useSession, { wrapper });
    await waitFor(() => expect(reloaded.result.current.auth.isLoading).toBe(false));
    expect(reloaded.result.current.auth.isAuthenticated).toBe(false);

    // Logging in starts a normal session, which a reload restores again.
    await act(() => reloaded.result.current.auth.login({ username: 'a', password: 'b' }));
    expect(reloaded.result.current.auth.isAuthenticated).toBe(true);
    reloaded.unmount();
    configureTokenStorage('session');
    configureTokenStorage('memory');
    const again = renderHook(useSession, { wrapper });
    await waitFor(() => expect(again.result.current.auth.isAuthenticated).toBe(true));
  });
});

test('refreshAuthToken({ force: true }) uses the cookie after a logout (e.g. single sign-on)', async () => {
  mockHttp(() => ({ status: 200, data: { token: 'sso' } }));
  markSignedOut();
  expect(await refreshAuthToken(LOGIN, { withCredentials: true })).toBeNull();
  expect(requests).toHaveLength(0);
  expect(await refreshAuthToken(LOGIN, { withCredentials: true, force: true })).toBe('sso');
  expect(isSignedOut()).toBe(false);
});

test('configured headers are not sent to origins that are not trusted', async () => {
  mockHttp(() => ({ status: 200, data: {} }));
  const client = new WpRestClient({ baseURL: REST, headers: { 'X-Api-Key': 'secret' } });
  await client.get('/wp/v2/posts');
  await client.get('https://other.example/data', undefined, { headers: { 'X-Own': '1' } });
  expect(requests[0].headers['X-Api-Key']).toBe('secret');
  expect(requests[1].headers['X-Api-Key']).toBeUndefined();
  expect(requests[1].headers['X-Own']).toBe('1');
});

describe('markup', () => {
  test.each(['_BLANK', 'shop', '_blank'])('links with target=%s get rel=noopener', (target) => {
    expect(sanitizeHtml(`<a href="https://x.example" target="${target}">x</a>`)).toContain(
      'rel="noopener noreferrer"'
    );
  });

  test('a block named like an Object method does not pick up a component', () => {
    const block = {
      blockName: 'constructor',
      attrs: {},
      innerBlocks: [],
      innerHTML: '<p>ok</p>',
      innerContent: ['<p>ok</p>'],
    };
    const { container } = render(<WpBlocks blocks={[block]} />);
    expect(container.textContent).toBe('ok');
  });

  test.each([
    'background:u\\72l(//evil.example/x)',
    'background:image-set("//evil.example/x" 1x)',
    'background:url(//evil.example/x)',
  ])('container styles that load a resource are dropped: %s', (style) => {
    const html = `<!-- wp:group --><div style='${style};color:red'><!-- wp:x/y /--></div><!-- /wp:group -->`;
    const { container } = render(
      <WpBlocks content={html} components={{ 'x/y': () => <i>y</i> }} />
    );
    expect(container.querySelector('i')).not.toBeNull();
    expect(container.innerHTML).not.toContain('evil');
    expect(container.innerHTML).toContain('red');
  });

  test('parseBlocks stays fast with many open blocks and stray closers', () => {
    const start = performance.now();
    parseBlocks('<!-- wp:a -->'.repeat(20_000) + '<!-- /wp:b -->'.repeat(20_000));
    expect(performance.now() - start).toBeLessThan(1000);
  });

  test('decodeEntities stays fast on hostile input', () => {
    const start = performance.now();
    decodeEntities('&'.repeat(400_000));
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
