import { act, renderHook, waitFor } from '@testing-library/react';
import { useAuth } from '@components/providers/WpAuthProvider';
import { usePosts } from '@hooks/usePosts';
import { clearTokens, getAuthToken, setAuthToken } from '@utils/auth';
import { createTestQueryClient, createWrapper } from '../testUtils';
import { authHeader, mockHttp, requests } from '../http';

const SIGNED_OUT = 'wp_react_signed_out';
const draft = { id: 1, title: { rendered: 'Secret draft of Ann' } };

const useBoth = () => ({ auth: useAuth(), posts: usePosts({ status: 'draft' }) });
const titles = (posts: unknown) => JSON.stringify(posts);

beforeEach(() => {
  clearTokens();
  window.localStorage.clear();
});
afterEach(() => {
  clearTokens();
  window.localStorage.clear();
});

test('the next user never sees data of a session whose user could not be loaded', async () => {
  setAuthToken('ann');
  let annIsBack = false;
  mockHttp((req) => {
    if (req.url.includes('/users/me')) {
      return annIsBack
        ? { status: 200, data: { id: 2, name: 'Bob', slug: 'bob' } }
        : { status: 503, data: {} };
    }
    if (req.url.includes('/token')) return { status: 200, data: { token: 'bob' } };
    return authHeader(req) === 'Bearer ann'
      ? { status: 200, data: [draft] }
      : { status: 403, data: { code: 'rest_forbidden', message: 'No' } };
  });
  const { result } = renderHook(useBoth, { wrapper: createWrapper() });
  await waitFor(() => expect(titles(result.current.posts.posts)).toContain('Secret'));
  await waitFor(() => expect(result.current.auth.isLoading).toBe(false));
  expect(result.current.auth.user).toBeNull();

  annIsBack = true;
  await act(() => result.current.auth.login({ username: 'bob', password: 'x' }) as Promise<void>);
  await waitFor(() => expect(result.current.auth.user?.name).toBe('Bob'));
  await waitFor(() => expect(result.current.posts.error).not.toBeNull());
  expect(titles(result.current.posts.posts)).not.toContain('Secret');
});

describe('logging out in another tab', () => {
  const start = async () => {
    setAuthToken('ann');
    mockHttp((req) => {
      if (req.url.includes('/users/me')) {
        return { status: 200, data: { id: 1, name: 'Ann', slug: 'ann' } };
      }
      return authHeader(req)
        ? { status: 200, data: [draft] }
        : { status: 401, data: { code: 'rest_forbidden' } };
    });
    const view = renderHook(useBoth, {
      wrapper: createWrapper({}, createTestQueryClient()),
    });
    await waitFor(() => expect(view.result.current.auth.user?.name).toBe('Ann'));
    await waitFor(() => expect(titles(view.result.current.posts.posts)).toContain('Secret'));
    return view;
  };

  test('logs out this tab too and drops its private data', async () => {
    const { result } = await start();
    window.localStorage.setItem(SIGNED_OUT, '1'); // what logout() does in the other tab
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: SIGNED_OUT, newValue: '1' }));
    });
    await waitFor(() => expect(result.current.auth.user).toBeNull());
    expect(getAuthToken()).toBeNull();
    await waitFor(() => expect(titles(result.current.posts.posts)).not.toContain('Secret'));
  });

  test('ignores other keys, and a logout that a newer login has replaced', async () => {
    const { result } = await start();
    const before = requests.length;
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'other', newValue: '1' }));
      window.dispatchEvent(new StorageEvent('storage', { key: SIGNED_OUT, newValue: '1' }));
      window.dispatchEvent(new StorageEvent('storage', { key: SIGNED_OUT, newValue: null }));
    });
    expect(result.current.auth.user?.name).toBe('Ann');
    expect(getAuthToken()).toBe('ann');
    expect(requests.length).toBe(before);
  });
});
