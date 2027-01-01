/**
 * @jest-environment node
 */
import { QueryClient } from '@tanstack/react-query';
import { WpRestClient } from '@api/WpRestClient';
import { itemQuery, postQuery, userQuery } from '@queries';
import { fetchItemBySlug, fetchPostBySlug } from '../../../src/queries/server';
import { mockHttp, requests } from '../../http';

const config = { restUrl: 'https://test.wp.site/wp-json' };
const client = () => WpRestClient.fromConfig(config);

// WordPress reads `slug` as a list. An empty list means "any post": it would send the newest one.
test.each(['', ' ', ',', ' , ', 'nope,hello', 'nope hello', 'nope\nhello'])(
  'the slug %j finds nothing and sends no request',
  async (slug) => {
    mockHttp(() => ({ status: 200, data: [{ id: 1, slug: 'newest' }] }));
    expect(await fetchPostBySlug(new QueryClient(), config, slug)).toBeNull();
    expect(await fetchItemBySlug(new QueryClient(), config, 'products', slug)).toBeNull();
    expect(requests).toHaveLength(0);
  }
);

test.each(['hello', 'سلام', '%d8%b3%d9%84', 'a-b_c'])('the slug %j is looked up', async (slug) => {
  mockHttp(() => ({ status: 200, data: [{ id: 1, slug }] }));
  expect(await fetchPostBySlug(new QueryClient(), config, slug)).toMatchObject({ id: 1 });
  expect(requests).toHaveLength(1);
});

// Route parameters are strings, whatever the types say.
test.each(['../users/me', '1/../../users', '1?context=edit', '', '0', '-1', '1.5'])(
  'the id %j cannot change which endpoint is called',
  async (value) => {
    mockHttp(() => ({ status: 200, data: {} }));
    const id = value as unknown as number;
    for (const query of [
      postQuery(client(), id),
      userQuery(client(), id),
      itemQuery(client(), 'pages', id),
    ]) {
      await expect(async () => query.queryFn()).rejects.toThrow('invalid id');
    }
    expect(requests).toHaveLength(0);
  }
);

test('numeric ids work, also as text', async () => {
  mockHttp(() => ({ status: 200, data: { id: 12 } }));
  await postQuery(client(), 12).queryFn();
  await postQuery(client(), '12' as unknown as number).queryFn();
  expect(requests.map((r) => new URL(r.url).pathname)).toEqual(
    Array(2).fill('/wp-json/wp/v2/posts/12')
  );
});
