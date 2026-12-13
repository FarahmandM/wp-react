import { renderHook, waitFor } from '@testing-library/react';
import { mockHttp, requests } from '../../http';
import { usePosts } from '@hooks/usePosts';
import { usePost } from '@hooks/usePost';
import { useMedia } from '@hooks/useMedia';
import { useCategories } from '@hooks/useCategories';
import { useApiClient } from '@hooks/useApiClient';
import { createWrapper, REST } from '../../testUtils';
import { clearTokens } from '@utils/auth';

beforeEach(() => clearTokens());

test('usePosts returns posts and pagination totals', async () => {
  mockHttp(() => ({
    status: 200,
    data: [{ id: 1, title: { rendered: 'Test Post' } }],
    headers: { 'x-wp-totalpages': '3', 'x-wp-total': '25' },
  }));

  const { result } = renderHook(() => usePosts({ per_page: 10 }), { wrapper: createWrapper() });
  await waitFor(() => expect(result.current.isLoading).toBe(false));

  expect(result.current.posts).toEqual([{ id: 1, title: { rendered: 'Test Post' } }]);
  expect(result.current.totalPages).toBe(3);
  expect(result.current.totalItems).toBe(25);
  expect(requests[0].url).toBe(`${REST}/wp/v2/posts?per_page=10&_embed=true`);
});

test('usePost exposes a WpApiError on failure', async () => {
  mockHttp(() => ({
    status: 404,
    data: { code: 'rest_post_invalid_id', message: 'Invalid post ID.' },
  }));
  const { result } = renderHook(() => usePost(1), { wrapper: createWrapper() });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(result.current.error).toMatchObject({ status: 404, message: 'Invalid post ID.' });
});

test('usePost does not fetch for invalid ids', async () => {
  mockHttp(() => ({ status: 200, data: {} }));
  renderHook(() => usePost(Number.NaN), { wrapper: createWrapper() });
  await new Promise((r) => setTimeout(r, 20));
  expect(requests).toHaveLength(0);
});

test('useMedia goes through the REST client and surfaces HTTP errors', async () => {
  mockHttp(() => ({ status: 500, data: { message: 'boom' } }));
  const { result } = renderHook(() => useMedia({ per_page: 5 }), { wrapper: createWrapper() });
  await waitFor(() => expect(result.current.isError).toBe(true));
  expect(requests[0].url).toBe(`${REST}/wp/v2/media?per_page=5`);
});

test('useCategories works with a REST URL ending in /wp/v2', async () => {
  mockHttp(() => ({ status: 200, data: [{ id: 3 }] }));
  const { result } = renderHook(() => useCategories(), {
    wrapper: createWrapper({ restUrl: `${REST}/wp/v2` }),
  });
  await waitFor(() => expect(result.current.isLoading).toBe(false));
  expect(result.current.categories).toEqual([{ id: 3 }]);
  expect(requests[0].url).toBe(`${REST}/wp/v2/categories`);
});

test('hooks share one client per provider, stable across renders', () => {
  const { result, rerender } = renderHook(() => useApiClient(), { wrapper: createWrapper() });
  const first = result.current;
  rerender();
  expect(result.current).toBe(first);
});
