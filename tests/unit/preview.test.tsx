import { act, renderHook, waitFor } from '@testing-library/react';
import { focusManager, QueryClient } from '@tanstack/react-query';
import { authHeader, mockHttp, requests, type Reply } from '../http';
import { createWrapper, REST } from '../testUtils';
import { usePreview } from '@hooks/usePreview';
import { createWpQueryClient } from '@components/providers/ReactQueryProvider';
import { getPreviewParams } from '@utils/preview';
import { clearTokens, getAuthToken, setAuthToken } from '@utils/auth';
import { fetchPreview } from '../../src/queries/server';

const TOKEN = `3.1798709567.${'a'.repeat(64)}`;
const SEARCH = `?id=12&token=${TOKEN}`;
const previews = () => requests.filter((r) => r.url.includes('/preview/'));
const serve = (reply: () => Reply) =>
  mockHttp((req) => (req.url.includes('/preview/') ? reply() : { status: 200, data: { id: 1 } }));

beforeEach(() => clearTokens());

describe('getPreviewParams', () => {
  const expected = { id: 12, token: TOKEN };
  test.each([
    ['query string', SEARCH],
    ['URLSearchParams', new URLSearchParams(SEARCH)],
    ['object (Next.js searchParams)', { id: '12', token: TOKEN }],
    ['repeated params', { id: ['12', '13'], token: [TOKEN] }],
  ])('reads a %s', (_, source) => expect(getPreviewParams(source)).toEqual(expected));

  test.each([
    null,
    undefined,
    '',
    '?id=12',
    `?token=${TOKEN}`,
    `?id=0&token=${TOKEN}`,
    `?id=1.5&token=${TOKEN}`,
    `?id=1/../2&token=${TOKEN}`,
    `?id=9999999999999999&token=${TOKEN}`,
    '?id=12&token=a%26b',
  ])('rejects %s', (source) => expect(getPreviewParams(source)).toBeNull());
});

test('loads the post with only the token of the link', async () => {
  setAuthToken('users-own-token');
  serve(() => ({ status: 200, data: { id: 12, title: { rendered: 'Draft' } } }));
  const { result } = renderHook(() => usePreview(SEARCH), { wrapper: createWrapper() });
  await waitFor(() => expect(result.current.post?.title.rendered).toBe('Draft'));
  expect(previews()[0].url).toBe(`${REST}/wp-react/v1/preview/12?_embed=true&token=${TOKEN}`);
  expect(authHeader(previews()[0])).toBeUndefined();
  expect(result.current).toMatchObject({ isInvalid: false, isExpired: false, error: null });
});

test.each([
  ['expired', { isExpired: true, isInvalid: false }],
  ['invalid', { isExpired: false, isInvalid: true }],
])('reports an %s link, once, and keeps the user logged in', async (kind, expected) => {
  setAuthToken('users-own-token');
  serve(() => ({ status: 403, data: { code: `wp_react_preview_${kind}`, message: 'No' } }));
  const { result } = renderHook(() => usePreview(SEARCH), {
    wrapper: createWrapper({}, createWpQueryClient()),
  });
  await waitFor(() => expect(result.current).toMatchObject({ post: undefined, ...expected }));
  expect(previews()).toHaveLength(1);
  expect(getAuthToken()).toBe('users-own-token');
});

test('a URL without parameters is invalid and sends no request', () => {
  serve(() => ({ status: 200 }));
  const { result } = renderHook(() => usePreview(''), { wrapper: createWrapper() });
  expect(result.current).toMatchObject({ isInvalid: true, isLoading: false, post: undefined });
  expect(previews()).toHaveLength(0);
});

test('shows the saved draft when the editor returns to the tab', async () => {
  let title = 'One';
  serve(() => ({ status: 200, data: { id: 12, title: { rendered: title } } }));
  const { result } = renderHook(() => usePreview(SEARCH), {
    wrapper: createWrapper({}, createWpQueryClient()),
  });
  await waitFor(() => expect(result.current.post?.title.rendered).toBe('One'));
  title = 'Two';
  act(() => {
    focusManager.setFocused(false);
    focusManager.setFocused(true);
  });
  await waitFor(() => expect(result.current.post?.title.rendered).toBe('Two'));
  focusManager.setFocused(undefined);
});

test('fetchPreview works on the server and rejects with the status', async () => {
  const qc = new QueryClient();
  const params = getPreviewParams(SEARCH)!;
  serve(() => ({ status: 200, data: { id: 12 } }));
  await expect(fetchPreview(qc, { restUrl: REST }, params)).resolves.toEqual({ id: 12 });
  serve(() => ({ status: 403, data: { code: 'wp_react_preview_expired', message: 'Old' } }));
  await expect(fetchPreview(qc, { restUrl: REST }, params)).rejects.toMatchObject({ status: 403 });
  await expect(fetchPreview(qc, { restUrl: REST }, { id: 0, token: 'x' })).rejects.toThrow('id');
});
