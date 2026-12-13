import React from 'react';
import { act, render, renderHook, waitFor } from '@testing-library/react';
import { mockHttp, requests } from '../../http';
import { createTestQueryClient, createWrapper, REST } from '../../testUtils';
import { clearTokens } from '@utils/auth';
import { applicationPasswordHeader } from '@utils/auth';
import { WpConfigProvider } from '@components/providers/WpConfigProvider';
import { usePageBySlug, usePostBySlug, useItemBySlug } from '@hooks/useBySlug';
import { useInfinitePosts } from '@hooks/useInfinitePosts';
import { useCollection, useCollectionItem, useTerms } from '@hooks/useCollection';
import { useCreatePost, useDeletePost, useUpdatePost } from '@hooks/usePostMutations';
import { useComments, useCreateComment } from '@hooks/useComments';
import { usePost } from '@hooks/usePost';
import { usePosts } from '@hooks/usePosts';
import { wpKeys } from '@queries';

beforeEach(() => clearTokens());

describe('fetch by slug', () => {
  test('usePostBySlug returns the first match', async () => {
    mockHttp(() => ({ status: 200, data: [{ id: 3, slug: 'hello' }] }));
    const { result } = renderHook(() => usePostBySlug('hello'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.data).toEqual({ id: 3, slug: 'hello' }));
    expect(result.current.isNotFound).toBe(false);
    const url = new URL(requests[0].url);
    expect(url.pathname).toBe('/wp-json/wp/v2/posts');
    expect(url.searchParams.get('slug')).toBe('hello');
    expect(url.searchParams.get('_embed')).toBe('true');
  });

  test('usePageBySlug reports not found without an error', async () => {
    mockHttp(() => ({ status: 200, data: [] }));
    const { result } = renderHook(() => usePageBySlug('nope'), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isNotFound).toBe(true));
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeNull();
    expect(new URL(requests[0].url).pathname).toBe('/wp-json/wp/v2/pages');
  });

  test('does not fetch without a slug, and supports custom namespaces', async () => {
    mockHttp(() => ({ status: 200, data: [{ id: 1 }] }));
    renderHook(() => usePostBySlug(undefined), { wrapper: createWrapper() });
    await new Promise((r) => setTimeout(r, 20));
    expect(requests).toHaveLength(0);

    const { result } = renderHook(
      () => useItemBySlug('product', 'shoe', { namespace: 'wc/v3', params: { _embed: false } }),
      { wrapper: createWrapper() }
    );
    await waitFor(() => expect(result.current.data).toEqual({ id: 1 }));
    const url = new URL(requests[0].url);
    expect(url.pathname).toBe('/wp-json/wc/v3/product');
    expect(url.searchParams.get('_embed')).toBe('false');
  });
});

test('useInfinitePosts loads pages until totalPages', async () => {
  mockHttp((req) => {
    const page = Number(new URL(req.url).searchParams.get('page'));
    return {
      status: 200,
      data: [{ id: page }],
      headers: { 'x-wp-totalpages': '2', 'x-wp-total': '2' },
    };
  });
  const { result } = renderHook(() => useInfinitePosts({ per_page: 1 }), {
    wrapper: createWrapper(),
  });
  await waitFor(() => expect(result.current.posts).toEqual([{ id: 1 }]));
  expect(result.current.hasNextPage).toBe(true);
  expect(result.current.totalItems).toBe(2);
  expect(result.current.totalPages).toBe(2);

  act(() => result.current.fetchNextPage());
  await waitFor(() => expect(result.current.posts).toEqual([{ id: 1 }, { id: 2 }]));
  expect(result.current.hasNextPage).toBe(false);

  act(() => result.current.fetchNextPage());
  await new Promise((r) => setTimeout(r, 20));
  expect(requests).toHaveLength(2);
});

test('useCollection, useCollectionItem and useTerms call the right endpoints', async () => {
  mockHttp((req) =>
    req.url.includes('/book/7')
      ? { status: 200, data: { id: 7 } }
      : { status: 200, data: [{ id: 1 }], headers: { 'x-wp-total': '1', 'x-wp-totalpages': '1' } }
  );
  const wrapper = createWrapper();
  const books = renderHook(() => useCollection('book', { per_page: 5 }), { wrapper });
  const book = renderHook(() => useCollectionItem('book', 7), { wrapper });
  const genres = renderHook(() => useTerms('genre'), { wrapper });
  await waitFor(() => expect(books.result.current.items).toEqual([{ id: 1 }]));
  await waitFor(() => expect(book.result.current.data).toEqual({ id: 7 }));
  await waitFor(() => expect(genres.result.current.items).toEqual([{ id: 1 }]));
  expect(books.result.current.totalItems).toBe(1);
  const urls = requests.map((r) => r.url);
  expect(urls).toContain(`${REST}/wp/v2/book?per_page=5`);
  expect(urls).toContain(`${REST}/wp/v2/book/7`);
  expect(urls).toContain(`${REST}/wp/v2/genre`);
});

test('useCollection surfaces an invalid rest base as an error without a request', async () => {
  mockHttp(() => ({ status: 200, data: [] }));
  const { result } = renderHook(() => useCollection('../users'), { wrapper: createWrapper() });
  await waitFor(() => expect(result.current.error).toBeTruthy());
  expect(requests).toHaveLength(0);
});

describe('mutations', () => {
  test('useCreatePost posts and refreshes post lists', async () => {
    let created = false;
    mockHttp((req) => {
      if (req.method === 'POST') {
        created = true;
        return { status: 201, data: { id: 10, title: { rendered: 'New' } } };
      }
      return { status: 200, data: created ? [{ id: 10 }] : [] };
    });
    const client = createTestQueryClient();
    const wrapper = createWrapper({}, client);
    const list = renderHook(() => usePosts(), { wrapper });
    await waitFor(() => expect(list.result.current.isLoading).toBe(false));
    const { result } = renderHook(() => useCreatePost(), { wrapper });
    await act(() => result.current.mutateAsync({ title: 'New', status: 'draft' }));
    const post = requests.find((r) => r.method === 'POST')!;
    expect(post.url).toBe(`${REST}/wp/v2/posts`);
    expect(post.data).toEqual({ title: 'New', status: 'draft' });
    await waitFor(() => expect(list.result.current.posts).toEqual([{ id: 10 }]));
  });

  test('useUpdatePost updates the cache at once and rolls back on failure', async () => {
    let fail = true;
    let title = 'Old';
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    mockHttp(async (req) => {
      if (req.method === 'GET') return { status: 200, data: { id: 4, title: { rendered: title } } };
      await gate;
      return fail
        ? { status: 403, data: { code: 'rest_cannot_edit', message: 'No.' } }
        : ((title = 'Saved'), { status: 200, data: { id: 4, title: { rendered: title } } });
    });
    const client = createTestQueryClient();
    const wrapper = createWrapper({}, client);
    const single = renderHook(() => usePost(4), { wrapper });
    await waitFor(() => expect(single.result.current.data?.title.rendered).toBe('Old'));

    const { result } = renderHook(() => useUpdatePost(), { wrapper });
    act(() => result.current.mutate({ id: 4, title: 'A <b>new</b> title' }));
    await waitFor(() =>
      expect(client.getQueryData<any>(wpKeys.post(4)).title.rendered).toBe(
        'A &#60;b&#62;new&#60;/b&#62; title'
      )
    );
    release();
    await waitFor(() => expect(result.current.isError).toBe(true));
    await waitFor(() => expect(single.result.current.data?.title.rendered).toBe('Old'));

    fail = false;
    await act(() => result.current.mutateAsync({ id: 4, status: 'publish' }));
    const posts = requests.filter((r) => r.method === 'POST');
    expect(posts[posts.length - 1].data).toEqual({ status: 'publish' });
    await waitFor(() => expect(single.result.current.data?.title.rendered).toBe('Saved'));
  });

  test('useUpdatePost and useDeletePost reject invalid ids and post types', async () => {
    mockHttp(() => ({ status: 200, data: {} }));
    const wrapper = createWrapper();
    const update = renderHook(() => useUpdatePost(), { wrapper });
    await expect(update.result.current.mutateAsync({ id: -1 })).rejects.toThrow(/invalid/);
    const del = renderHook(() => useDeletePost({ postType: 'x/../users' }), { wrapper });
    await expect(del.result.current.mutateAsync({ id: 1 })).rejects.toThrow(/invalid/);
    expect(requests).toHaveLength(0);
  });

  test('useDeletePost trashes by default and deletes with force', async () => {
    mockHttp(() => ({ status: 200, data: { deleted: true } }));
    const client = createTestQueryClient();
    client.setQueryData(['wp-item', 'wp/v2', 'book', 3], { id: 3 });
    const { result } = renderHook(() => useDeletePost({ postType: 'book' }), {
      wrapper: createWrapper({}, client),
    });
    await act(() => result.current.mutateAsync({ id: 3 }));
    await act(() => result.current.mutateAsync({ id: 3, force: true }));
    expect(requests.map((r) => [r.method, r.url])).toEqual([
      ['DELETE', `${REST}/wp/v2/book/3`],
      ['DELETE', `${REST}/wp/v2/book/3?force=true`],
    ]);
    expect(client.getQueryData(['wp-item', 'wp/v2', 'book', 3])).toBeUndefined();
  });
});

describe('comments', () => {
  test('useComments lists comments of a post', async () => {
    mockHttp(() => ({
      status: 200,
      data: [{ id: 1, post: 5 }],
      headers: { 'x-wp-total': '1', 'x-wp-totalpages': '1' },
    }));
    const { result } = renderHook(() => useComments(5, { order: 'asc' }), {
      wrapper: createWrapper(),
    });
    await waitFor(() => expect(result.current.comments).toEqual([{ id: 1, post: 5 }]));
    expect(result.current.totalItems).toBe(1);
    expect(requests[0].url).toBe(`${REST}/wp/v2/comments?order=asc&post=5`);
  });

  test('useComments does nothing without a valid post id', async () => {
    mockHttp(() => ({ status: 200, data: [] }));
    renderHook(() => useComments(undefined), { wrapper: createWrapper() });
    await new Promise((r) => setTimeout(r, 20));
    expect(requests).toHaveLength(0);
  });

  test('useCreateComment validates input and refreshes the list', async () => {
    mockHttp((req) =>
      req.method === 'POST'
        ? { status: 201, data: { id: 2, post: 5, status: 'hold' } }
        : { status: 200, data: [] }
    );
    const client = createTestQueryClient();
    const wrapper = createWrapper({}, client);
    const list = renderHook(() => useComments(5), { wrapper });
    await waitFor(() => expect(list.result.current.isLoading).toBe(false));
    const { result } = renderHook(() => useCreateComment(), { wrapper });

    await expect(result.current.mutateAsync({ post: 5, content: '   ' })).rejects.toThrow(/empty/);
    await expect(result.current.mutateAsync({ post: 0, content: 'x' })).rejects.toThrow(/invalid/);
    const comment = await act(() => result.current.mutateAsync({ post: 5, content: 'Nice!' }));
    expect(comment.status).toBe('hold');
    await waitFor(() => expect(requests.filter((r) => r.method === 'GET')).toHaveLength(2));
  });
});

describe('application passwords in the browser', () => {
  test('WpConfigProvider refuses them', () => {
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    expect(() =>
      render(
        <WpConfigProvider
          config={{ restUrl: REST, applicationPassword: { username: 'a', password: 'b' } }}
        >
          <div />
        </WpConfigProvider>
      )
    ).toThrow(/applicationPassword/);
    spy.mockRestore();
  });

  test('the header helper refuses to run in a browser', () => {
    expect(() => applicationPasswordHeader({ username: 'a', password: 'b' }, REST)).toThrow(
      /server/i
    );
  });
});
