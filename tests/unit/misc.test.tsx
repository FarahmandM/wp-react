import { render, renderHook, screen, waitFor } from '@testing-library/react';
import { mockHttp, requests } from '../http';
import { ErrorBoundary } from '@components/ErrorBoundary';
import { ReactQueryProvider, createWpQueryClient } from '@components/providers/ReactQueryProvider';
import { WpConfigProvider, useWpConfig } from '@components/providers/WpConfigProvider';
import { usePages } from '@hooks/usePages';
import { useUser } from '@hooks/useUser';
import { useGraphQLPosts } from '@hooks/useGraphQLPosts';
import { initializeWpReact } from '@core/init';
import { getConfig } from '@core/config';
import { getCache, setCache } from '@core/cache';
import { formatDate, toPlainText, truncate } from '@utils/formatters';
import { instrumentedFetchPosts } from '@utils/telemetry';
import { getAuthToken, setAuthToken, configureTokenStorage, clearTokens } from '@utils/auth';
import { WpApiError } from '@api/WpRestClient';
import { createWrapper, REST } from '../testUtils';

afterEach(() => {
  configureTokenStorage('memory');
  clearTokens();
});

test('ErrorBoundary renders the fallback on error', () => {
  const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
  const Boom = () => {
    throw new Error('boom');
  };
  render(
    <ErrorBoundary fallback={<p>fallback</p>}>
      <Boom />
    </ErrorBoundary>
  );
  expect(screen.getByText('fallback')).toBeInTheDocument();
  spy.mockRestore();
});

test('ReactQueryProvider renders children', () => {
  render(
    <ReactQueryProvider enableDevtools={false}>
      <p>child</p>
    </ReactQueryProvider>
  );
  expect(screen.getByText('child')).toBeInTheDocument();
});

test('default query client does not retry client errors', () => {
  const retry = createWpQueryClient().getDefaultOptions().queries!.retry as (
    n: number,
    e: unknown
  ) => boolean;
  expect(retry(0, new WpApiError('x', { status: 404 }))).toBe(false);
  expect(retry(0, new WpApiError('x', { status: 401 }))).toBe(false);
  expect(retry(0, new WpApiError('x', { status: 429 }))).toBe(true);
  expect(retry(0, new WpApiError('x', { status: 503 }))).toBe(true);
  expect(retry(3, new WpApiError('x', { status: 503 }))).toBe(false);
});

test('initializeWpReact sets the global config, used without a provider', () => {
  const result = initializeWpReact({
    restUrl: 'https://global.test/wp-json',
    tokenStorage: 'session',
  });
  expect(typeof result.version).toBe('string');
  expect(getConfig().restUrl).toBe('https://global.test/wp-json');
  const { result: hook } = renderHook(() => useWpConfig());
  expect(hook.current.restUrl).toBe('https://global.test/wp-json');
  setAuthToken('t');
  expect(sessionStorage.getItem('wp_jwt')).toBe('t');
});

test('nested providers inherit and override', () => {
  const { result } = renderHook(() => useWpConfig(), {
    wrapper: ({ children }) => (
      <WpConfigProvider config={{ restUrl: REST, graphqlUrl: 'https://a.test/graphql' }}>
        <WpConfigProvider config={{ graphqlUrl: 'https://b.test/graphql' }}>
          {children}
        </WpConfigProvider>
      </WpConfigProvider>
    ),
  });
  expect(result.current.restUrl).toBe(REST);
  expect(result.current.graphqlUrl).toBe('https://b.test/graphql');
});

test('tokenStorage in provider config applies before children read tokens', () => {
  sessionStorage.setItem('wp_jwt', 'from-session');
  configureTokenStorage('memory');
  sessionStorage.setItem('wp_jwt', 'from-session');
  renderHook(() => getAuthToken(), {
    wrapper: ({ children }) => (
      <WpConfigProvider config={{ restUrl: REST, tokenStorage: 'session' }}>
        {children}
      </WpConfigProvider>
    ),
  });
  expect(getAuthToken()).toBe('from-session');
});

test('usePages and useUser fetch through the client', async () => {
  mockHttp((req) => ({ status: 200, data: req.url.includes('/pages') ? [{ id: 1 }] : { id: 2 } }));
  const pages = renderHook(() => usePages(), { wrapper: createWrapper() });
  const user = renderHook(() => useUser(2), { wrapper: createWrapper() });
  await waitFor(() => expect(pages.result.current.data).toEqual([{ id: 1 }]));
  await waitFor(() => expect(user.result.current.user).toEqual({ id: 2 }));
  expect(requests.map((r) => r.url).sort()).toEqual([
    `${REST}/wp/v2/pages`,
    `${REST}/wp/v2/users/2`,
  ]);
});

test('useGraphQLPosts stays idle without a GraphQL URL', () => {
  const { result } = renderHook(() => useGraphQLPosts(), { wrapper: createWrapper() });
  expect(result.current.fetchStatus).toBe('idle');
});

test('instrumentedFetchPosts uses the global config', async () => {
  initializeWpReact({ restUrl: REST });
  mockHttp(() => ({ status: 200, data: [{ id: 9 }] }));
  await expect(instrumentedFetchPosts({})).resolves.toEqual([{ id: 9 }]);
  mockHttp(() => ({ status: 500, data: {} }));
  await expect(instrumentedFetchPosts({})).rejects.toBeInstanceOf(WpApiError);
});

test('cache and formatters', () => {
  setCache('k', 1, 1000);
  expect(getCache('k')).toBe(1);
  setCache('old', 1, -1);
  expect(getCache('old')).toBeNull();
  expect(truncate('abcdef', 3)).toBe('abc...');
  expect(truncate('ab', 3)).toBe('ab');
  expect(formatDate('not a date')).toBe('');
  expect(formatDate('2024-01-02T00:00:00Z', 'en-US')).toMatch(/2024/);
});

test.each([
  ['<strong>Error:</strong> Wrong password.', 'Error: Wrong password.'],
  ['<scr<script>ipt>alert(1)</script>', 'iptalert(1)'],
  ['<script', 'script'],
  ['a < b > c', 'a  c'],
])('toPlainText(%p) never leaves angle brackets', (input, expected) => {
  const out = toPlainText(input);
  expect(out).not.toMatch(/[<>]/);
  expect(out).toBe(expected);
});

test('toPlainText is linear on adversarial input', () => {
  const started = Date.now();
  expect(toPlainText('<'.repeat(200000))).toBe('');
  expect(toPlainText('<a'.repeat(100000))).toBe('a'.repeat(100000));
  expect(Date.now() - started).toBeLessThan(500);
});
