/**
 * @jest-environment node
 */
import { QueryClient, dehydrate } from '@tanstack/react-query';
import { authHeader, mockHttp, requests } from '../../http';
import { WpRestClient } from '@api/WpRestClient';
import { WpGraphQLClient } from '@api/WpGraphQLClient';
import { applicationPasswordHeader, clearTokens, setAuthToken } from '@utils/auth';
import {
  createServerClient,
  fetchItemBySlug,
  fetchPageBySlug,
  fetchPostBySlug,
  fetchRankMathSeo,
  fetchSearch,
  fetchGraphQLQuery,
  prefetchGraphQLQuery,
  prefetchCategories,
  prefetchCollection,
  prefetchInfinitePosts,
  prefetchPages,
  prefetchPost,
  prefetchPostBySlug,
  prefetchPageBySlug,
  prefetchPosts,
} from '../../../src/queries/server';
import { assertRestPath, wpKeys } from '@queries';

const REST = 'https://site.test/wp-json';
const qc = () => new QueryClient({ defaultOptions: { queries: { retry: false } } });

beforeEach(() => clearTokens());

test('server clients never send the shared stored token', async () => {
  setAuthToken('someone-elses-token');
  mockHttp(() => ({ status: 200, data: [] }));
  await createServerClient({ restUrl: REST }).get('/wp/v2/posts');
  expect(authHeader(requests[0])).toBeUndefined();
});

test('server clients send an application password as Basic auth', async () => {
  setAuthToken('tok');
  mockHttp(() => ({ status: 200, data: [] }));
  const client = createServerClient({
    restUrl: REST,
    applicationPassword: { username: 'editor', password: 'abcd efgh ijkl' },
  });
  await client.get('/wp/v2/posts', { status: 'draft' });
  expect(authHeader(requests[0])).toBe(
    `Basic ${Buffer.from('editor:abcdefghijkl').toString('base64')}`
  );
});

test('application passwords do not trigger the token refresh on 401', async () => {
  mockHttp(() => ({ status: 401, data: { code: 'invalid_username' } }));
  const client = new WpRestClient({
    baseURL: REST,
    applicationPassword: { username: 'a', password: 'b' },
  });
  await expect(client.get('/wp/v2/posts')).rejects.toMatchObject({ status: 401 });
  expect(requests).toHaveLength(1);
});

test('application passwords require https (except localhost) and complete credentials', () => {
  const creds = { username: 'a', password: 'b' };
  expect(() => applicationPasswordHeader(creds, 'http://site.test/wp-json')).toThrow(/https/);
  expect(() => applicationPasswordHeader(creds, 'http://localhost:8080/wp-json')).not.toThrow();
  expect(() => applicationPasswordHeader(creds, '/wp-json')).toThrow();
  expect(() => applicationPasswordHeader({ username: 'a', password: '' }, REST)).toThrow();
});

test('an application password is never sent to a trusted origin over plain http', async () => {
  mockHttp(() => ({ status: 200, data: [] }));
  const client = createServerClient({
    restUrl: REST,
    trustedOrigins: ['http://plain.test'],
    applicationPassword: { username: 'a', password: 'b' },
  });
  await expect(client.get('http://plain.test/x')).rejects.toThrow(/https/);
  expect(requests).toHaveLength(0);
});

test('prefetch helpers use the same keys as the hooks', async () => {
  mockHttp((req) => {
    if (req.url.includes('slug=missing')) return { status: 200, data: [] };
    if (req.url.includes('slug=')) return { status: 200, data: [{ id: 9, slug: 'x' }] };
    if (req.url.includes('/posts/5')) return { status: 200, data: { id: 5 } };
    return {
      status: 200,
      data: [{ id: 1 }],
      headers: { 'x-wp-total': '1', 'x-wp-totalpages': '1' },
    };
  });
  const client = qc();
  const config = { restUrl: REST };
  await prefetchPosts(client, config, { per_page: 3 });
  await prefetchPost(client, config, 5);
  await prefetchPages(client, config);
  await prefetchCategories(client, config);
  await prefetchInfinitePosts(client, config, { per_page: 2 });
  await prefetchCollection(client, config, 'product', { per_page: 2 }, 'wc/v3');
  await prefetchPostBySlug(client, config, 'x');
  await prefetchPageBySlug(client, config, 'x');

  expect(client.getQueryData(wpKeys.posts({ per_page: 3 }))).toMatchObject({
    posts: [{ id: 1 }],
    totalItems: 1,
  });
  expect(client.getQueryData(wpKeys.post(5))).toEqual({ id: 5 });
  expect(client.getQueryData(wpKeys.itemBySlug('wp/v2', 'posts', 'x', undefined))).toEqual({
    id: 9,
    slug: 'x',
  });
  expect(requests.map((r) => r.url)).toContain(`${REST}/wc/v3/product?per_page=2`);
  expect(dehydrate(client).queries.length).toBe(8);

  const shared = WpRestClient.fromConfig(config);
  await expect(fetchPostBySlug(client, shared, 'missing')).resolves.toBeNull();
  await expect(fetchPageBySlug(client, config, 'x')).resolves.toMatchObject({ id: 9 });
  await expect(fetchItemBySlug(client, config, 'book', 'x')).resolves.toMatchObject({ id: 9 });
});

test('rejects REST paths that could change the endpoint', async () => {
  expect(() => assertRestPath('../users', 'restBase')).toThrow();
  expect(() => assertRestPath('posts?x=1', 'restBase')).toThrow();
  expect(() => assertRestPath('wp//v2', 'namespace')).toThrow();
  expect(assertRestPath('wc/v3', 'namespace')).toBe('wc/v3');
  mockHttp(() => ({ status: 200, data: [] }));
  await expect(fetchItemBySlug(qc(), { restUrl: REST }, 'a/b', 'x')).rejects.toThrow(/invalid/);
  expect(requests).toHaveLength(0);
});

test('fetchRankMathSeo parses the head returned by Rank Math', async () => {
  mockHttp(() => ({
    status: 200,
    data: {
      success: true,
      head: '<title>Hello &amp; welcome</title><meta name="description" content="Desc">',
    },
  }));
  const seo = await fetchRankMathSeo(qc(), { restUrl: REST }, 'https://site.test/hello/');
  expect(seo).toMatchObject({ title: 'Hello & welcome', description: 'Desc', source: 'rankmath' });
  const url = new URL(requests[0].url);
  expect(url.pathname).toBe('/wp-json/rankmath/v1/getHead');
  expect(url.searchParams.get('url')).toBe('https://site.test/hello/');

  mockHttp(() => ({ status: 200, data: { success: false } }));
  await expect(fetchRankMathSeo(qc(), { restUrl: REST }, 'https://site.test/x')).rejects.toThrow();
});

test('fetchSearch uses the same key as useSearch', async () => {
  mockHttp(() => ({ status: 200, data: [{ id: 1, title: 'Hi' }], headers: { 'x-wp-total': '1' } }));
  const client = qc();
  const page = await fetchSearch(client, { restUrl: REST }, '  hello ', { subtype: 'page' });
  expect(page).toMatchObject({ items: [{ id: 1 }], totalItems: 1 });
  expect(
    client.getQueryData(wpKeys.search({ search: 'hello', type: 'post', subtype: 'page' }))
  ).toBeDefined();
});

describe('GraphQL on the server', () => {
  const GQL = 'https://site.test/graphql';
  const respond = (body: unknown) =>
    jest.fn(
      async () =>
        new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
    );

  test('fetchGraphQLQuery and prefetchGraphQLQuery cache under the hook key', async () => {
    const fetchFn = respond({ data: { generalSettings: { title: 'Site' } } });
    const gql = new WpGraphQLClient({ endpoint: GQL, fetch: fetchFn as unknown as typeof fetch });
    const client = qc();
    const query = '{ generalSettings { title } }';
    await expect(fetchGraphQLQuery(client, gql, query)).resolves.toEqual({
      generalSettings: { title: 'Site' },
    });
    expect(client.getQueryData(wpKeys.graphql(GQL, query, undefined))).toBeDefined();
    await prefetchGraphQLQuery(client, gql, '{ other }', { a: 1 });
    expect(client.getQueryData(wpKeys.graphql(GQL, '{ other }', { a: 1 }))).toBeDefined();
    expect(gql.endpoint).toBe(GQL);
  });

  test('fetchGraphQLQuery builds a client from a config and reports GraphQL errors', async () => {
    await expect(fetchGraphQLQuery(qc(), { graphqlUrl: '' }, '{ a }')).rejects.toThrow(
      /not configured/
    );
  });

  test('a GraphQL request can be cancelled', async () => {
    const fetchFn = jest.fn(
      (_url: unknown, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) => {
          init.signal.addEventListener('abort', () => reject(new Error('aborted')));
        })
    );
    const gql = new WpGraphQLClient({ endpoint: GQL, fetch: fetchFn as unknown as typeof fetch });
    const controller = new AbortController();
    const pending = gql.request('{ a }', undefined, { signal: controller.signal });
    controller.abort();
    await expect(pending).rejects.toThrow(/abort/);
  });
});
