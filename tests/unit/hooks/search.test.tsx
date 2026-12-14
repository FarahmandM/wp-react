import { act, renderHook, waitFor } from '@testing-library/react';
import { mockHttp, requests } from '../../http';
import { createWrapper } from '../../testUtils';
import { useSearch } from '@hooks/useSearch';
import { useDebouncedValue } from '@hooks/useDebouncedValue';

const results = (term: string) => ({
  status: 200,
  data: [
    {
      id: 1,
      title: `About ${term}`,
      url: 'https://site.test/about',
      type: 'post',
      subtype: 'page',
    },
  ],
  headers: { 'x-wp-total': '1', 'x-wp-totalpages': '1' },
});
const searchedFor = () => requests.map((r) => new URL(r.url).searchParams.get('search'));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('useDebouncedValue waits for the value to settle', async () => {
  const { result, rerender } = renderHook(({ v }) => useDebouncedValue(v, 30), {
    initialProps: { v: 'a' },
  });
  rerender({ v: 'ab' });
  expect(result.current).toBe('a');
  await waitFor(() => expect(result.current).toBe('ab'));
  const instant = renderHook(({ v }) => useDebouncedValue(v, 0), { initialProps: { v: 1 } });
  instant.rerender({ v: 2 });
  expect(instant.result.current).toBe(2);
});

test('useSearch debounces typing and only searches the final term', async () => {
  mockHttp((req) => results(new URL(req.url).searchParams.get('search')!));
  const { result, rerender } = renderHook(({ term }) => useSearch(term, { debounce: 40 }), {
    initialProps: { term: '' },
    wrapper: createWrapper(),
  });
  for (const term of ['w', 'wo', 'wor', 'word', ' wordpress ']) {
    rerender({ term });
    await act(() => wait(5));
  }
  expect(result.current.isDebouncing).toBe(true);
  await waitFor(() => expect(result.current.results).toHaveLength(1));
  expect(searchedFor()).toEqual(['wordpress']);
  expect(result.current).toMatchObject({
    searchedTerm: 'wordpress',
    totalItems: 1,
    totalPages: 1,
    isDebouncing: false,
    error: null,
  });
  const url = new URL(requests[0].url);
  expect(url.pathname).toBe('/wp-json/wp/v2/search');
  expect(url.searchParams.get('type')).toBe('post');
});

test('useSearch ignores short terms and clears results when the box is emptied', async () => {
  mockHttp((req) => results(new URL(req.url).searchParams.get('search')!));
  const { result, rerender } = renderHook(({ term }) => useSearch(term, { debounce: 0 }), {
    initialProps: { term: 'a' },
    wrapper: createWrapper(),
  });
  await act(() => wait(20));
  expect(requests).toHaveLength(0);
  rerender({ term: 'react' });
  await waitFor(() => expect(result.current.results).toHaveLength(1));
  rerender({ term: '' });
  expect(result.current.results).toEqual([]);
  expect(result.current.searchedTerm).toBe('');
});

test('useSearch keeps previous results while the next term loads', async () => {
  let release!: () => void;
  mockHttp(async (req) => {
    const term = new URL(req.url).searchParams.get('search')!;
    if (term === 'second') await new Promise<void>((r) => (release = r));
    return results(term);
  });
  const { result, rerender } = renderHook(({ term }) => useSearch(term, { debounce: 0 }), {
    initialProps: { term: 'first' },
    wrapper: createWrapper(),
  });
  await waitFor(() => expect(result.current.results[0]?.title).toBe('About first'));
  rerender({ term: 'second' });
  await waitFor(() => expect(result.current.isFetching).toBe(true));
  expect(result.current.results[0]?.title).toBe('About first');
  expect(result.current.isLoading).toBe(false);
  act(() => release());
  await waitFor(() => expect(result.current.results[0]?.title).toBe('About second'));
});

test('useSearch passes type, subtypes and paging', async () => {
  mockHttp(() => results('x'));
  renderHook(
    () =>
      useSearch('shoes', {
        debounce: 0,
        type: 'post',
        subtype: ['post', 'product'],
        perPage: 5,
        page: 2,
        params: { _embed: true },
      }),
    { wrapper: createWrapper() }
  );
  await waitFor(() => expect(requests).toHaveLength(1));
  const q = new URL(requests[0].url).searchParams;
  expect(Object.fromEntries(q)).toEqual({
    _embed: 'true',
    search: 'shoes',
    type: 'post',
    subtype: 'post,product',
    per_page: '5',
    page: '2',
  });
});

test('useSearch reports invalid subtypes as an error without a request', async () => {
  mockHttp(() => results('x'));
  const { result } = renderHook(() => useSearch('x y', { debounce: 0, subtype: '../users' }), {
    wrapper: createWrapper(),
  });
  await waitFor(() => expect(result.current.error).toBeTruthy());
  const bad = renderHook(() => useSearch('x y', { debounce: 0, type: 'user' as any }), {
    wrapper: createWrapper(),
  });
  await waitFor(() => expect(bad.result.current.error?.message).toMatch(/search type/));
  expect(requests).toHaveLength(0);
});

test('useSearch can be disabled', async () => {
  mockHttp(() => results('x'));
  const { result } = renderHook(() => useSearch('react', { debounce: 0, enabled: false }), {
    wrapper: createWrapper(),
  });
  await act(() => wait(20));
  expect(requests).toHaveLength(0);
  expect(result.current.isLoading).toBe(false);
});

test('useSearch returns titles as plain text, as WordPress sends HTML', async () => {
  mockHttp(() => ({
    status: 200,
    // Real responses from WordPress 7.2: a post, and a term (no subtype, type = taxonomy).
    data: [
      {
        id: 32,
        title: 'Tom &#038; Jerry&#8217;s &#8220;quotes&#8221; <b>bold</b>',
        url: 'https://site.test/tom-jerry/',
        type: 'post',
        subtype: 'post',
      },
      { id: 4, title: 'Sci-Fi', url: 'https://site.test/genre/sci-fi/', type: 'genre' },
    ],
    headers: { 'x-wp-total': '2', 'x-wp-totalpages': '1' },
  }));
  const { result } = renderHook(() => useSearch('tom', { debounce: 0 }), {
    wrapper: createWrapper(),
  });
  await waitFor(() => expect(result.current.results).toHaveLength(2));
  expect(result.current.results[0].title).toBe('Tom & Jerry’s “quotes” bold');
  expect(result.current.results[1]).toMatchObject({ title: 'Sci-Fi', type: 'genre' });
  expect(result.current.results[1].subtype).toBeUndefined();
});
