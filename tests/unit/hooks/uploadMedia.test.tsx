import { act, renderHook, waitFor } from '@testing-library/react';
import axios, { type AxiosAdapter } from 'axios';
import { authHeader, mockHttp, requests, type Reply } from '../../http';
import { createTestQueryClient, createWrapper, REST } from '../../testUtils';
import { useUploadMedia } from '@hooks/useUploadMedia';
import { useMedia } from '@hooks/useMedia';
import { clearTokens, setAuthToken } from '@utils/auth';

const file = new File(['img'], 'photo.jpg', { type: 'image/jpeg' });
const uploads = () => requests.filter((r) => r.method === 'POST');
const serve = (reply: () => Reply | Promise<Reply>) =>
  mockHttp((req) => (req.method === 'POST' ? reply() : { status: 200, data: [] }));

beforeEach(() => clearTokens());

test('uploads the file and its texts, and refreshes media lists', async () => {
  setAuthToken('tok');
  serve(() => ({ status: 201, data: { id: 9, source_url: 'x' } }));
  const wrapper = createWrapper({}, createTestQueryClient());
  const { result } = renderHook(() => ({ up: useUploadMedia(), list: useMedia({ page: 1 }) }), {
    wrapper,
  });
  await waitFor(() => expect(result.current.list.isSuccess).toBe(true));
  const lists = () => requests.filter((r) => r.method === 'GET' && r.url.includes('/media')).length;
  const before = lists();
  const onProgress = jest.fn();

  await act(async () => {
    const media = await result.current.up.mutateAsync({
      file,
      title: 'Titel',
      alt: '',
      postId: 3,
      onProgress,
    });
    expect(media.id).toBe(9);
  });

  const [upload] = uploads();
  expect(upload.url).toBe(`${REST}/wp/v2/media`);
  expect(authHeader(upload)).toBe('Bearer tok');
  expect(upload.data).toBeInstanceOf(FormData);
  expect([...upload.data.entries()].map(([k, v]: any) => [k, v.name ?? v])).toEqual([
    ['title', 'Titel'],
    ['alt_text', ''],
    ['post', '3'],
    ['file', 'photo.jpg'],
  ]);
  expect(onProgress.mock.calls).toEqual([[0], [100]]);
  expect(result.current.up.progress).toBe(100);
  await waitFor(() => expect(lists()).toBe(before + 1));
});

test('refuses a Blob without a name and an invalid post id, without a request', async () => {
  serve(() => ({ status: 201 }));
  const { result } = renderHook(() => useUploadMedia(), { wrapper: createWrapper() });
  await act(async () => {
    await expect(result.current.mutateAsync({ file: new Blob(['x']) })).rejects.toThrow('fileName');
    await expect(result.current.mutateAsync({ file, postId: 0 })).rejects.toThrow('post id');
  });
  expect(uploads()).toHaveLength(0);
});

test('reports progress, has no timeout, and can be cancelled', async () => {
  const original = axios.defaults.adapter;
  let timeout: number | undefined;
  const adapter: AxiosAdapter = (config) =>
    new Promise((_, reject) => {
      timeout = config.timeout;
      config.onUploadProgress?.({ loaded: 50, total: 200 } as any);
      config.signal?.addEventListener?.('abort', () => reject(new axios.CanceledError()));
    });
  axios.defaults.adapter = adapter;
  try {
    const { result } = renderHook(() => useUploadMedia(), { wrapper: createWrapper() });
    act(() => result.current.mutate({ file }));
    await waitFor(() => expect(result.current.progress).toBe(25));
    expect(timeout).toBe(0);
    act(() => result.current.cancel());
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toMatchObject({ code: 'ERR_CANCELED' });
  } finally {
    axios.defaults.adapter = original;
  }
});
