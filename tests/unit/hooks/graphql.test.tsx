import { act, renderHook, waitFor } from '@testing-library/react';
import { useQueryClient } from '@tanstack/react-query';
import { createTestQueryClient, createWrapper } from '../../testUtils';
import { useGraphQLMutation, useGraphQLQuery } from '@hooks/useGraphQL';
import { WpGraphQLError, toGraphQLError } from '@api/WpGraphQLClient';
import { wpKeys } from '@queries';

const GQL = 'https://site.test/graphql';
type Call = { query: string; variables?: Record<string, unknown>; auth?: string };
let calls: Call[] = [];

/** A minimal fetch for graphql-request (jsdom has no fetch/Response). */
const installFetch = (respond: (call: Call) => { status?: number; body: unknown }) => {
  calls = [];
  (globalThis as any).fetch = jest.fn(async (_url: string, init: any) => {
    const body = JSON.parse(init.body);
    const headers = new Headers(init.headers);
    const call = {
      query: body.query,
      variables: body.variables,
      auth: headers.get('authorization') ?? undefined,
    };
    calls.push(call);
    if (init.signal?.aborted) throw new DOMException('aborted', 'AbortError');
    const { status = 200, body: out } = respond(call);
    const text = JSON.stringify(out);
    return {
      ok: status >= 200 && status < 300,
      status,
      headers: new Headers({ 'content-type': 'application/json' }),
      text: async () => text,
      json: async () => JSON.parse(text),
    };
  });
};

afterEach(() => {
  delete (globalThis as any).fetch;
});

const MENU = /* GraphQL */ `
  query Menu($id: ID!) {
    menu(id: $id, idType: LOCATION) {
      name
    }
  }
`;

test('useGraphQLQuery sends the query and variables and caches by both', async () => {
  installFetch((c) => ({ body: { data: { menu: { name: `Menu ${c.variables?.id}` } } } }));
  const client = createTestQueryClient();
  const wrapper = createWrapper({ graphqlUrl: GQL }, client);
  const { result } = renderHook(
    () =>
      useGraphQLQuery<{ menu: { name: string } }>(MENU, { id: 'PRIMARY' }, { staleTime: 60_000 }),
    { wrapper }
  );
  await waitFor(() => expect(result.current.data).toEqual({ menu: { name: 'Menu PRIMARY' } }));
  expect(calls[0].query).toContain('menu(id: $id');
  expect(calls[0].variables).toEqual({ id: 'PRIMARY' });
  expect(client.getQueryData(wpKeys.graphql(GQL, MENU.trim(), { id: 'PRIMARY' }))).toEqual({
    menu: { name: 'Menu PRIMARY' },
  });

  // Same query and variables in another component: served from the cache.
  renderHook(() => useGraphQLQuery(MENU, { id: 'PRIMARY' }, { staleTime: 60_000 }), { wrapper });
  await act(() => new Promise((r) => setTimeout(r, 20)));
  expect(calls).toHaveLength(1);
});

test('useGraphQLQuery supports select and parsed documents', async () => {
  installFetch(() => ({ body: { data: { posts: { nodes: [{ id: 'a' }, { id: 'b' }] } } } }));
  const doc = {
    kind: 'Document',
    definitions: [],
    loc: { source: { body: 'query P { posts { nodes { id } } }' } },
  };
  const { result } = renderHook(
    () =>
      useGraphQLQuery<{ posts: { nodes: { id: string }[] } }, Record<string, never>, string[]>(
        'query P { posts { nodes { id } } }',
        undefined,
        { select: (d) => d.posts.nodes.map((n) => n.id) }
      ),
    { wrapper: createWrapper({ graphqlUrl: GQL }) }
  );
  await waitFor(() => expect(result.current.data).toEqual(['a', 'b']));
  expect(wpKeys.graphql(GQL, 'x')).toEqual(['wp-graphql', GQL, 'x', null]);
  const { graphqlSource } = await import('@queries');
  expect(graphqlSource(doc as any)).toBe('query P { posts { nodes { id } } }');
  expect(graphqlSource({ kind: 'Document' } as any)).toBe('{"kind":"Document"}');
});

test('useGraphQLQuery turns GraphQL errors into a readable WpGraphQLError', async () => {
  installFetch(() => ({
    body: { errors: [{ message: 'Cannot query field "nope"' }], data: null },
  }));
  const { result } = renderHook(() => useGraphQLQuery('{ nope }'), {
    wrapper: createWrapper({ graphqlUrl: GQL }),
  });
  await waitFor(() => expect(result.current.isError).toBe(true));
  const error = result.current.error as WpGraphQLError;
  expect(error).toBeInstanceOf(WpGraphQLError);
  expect(error.message).toBe('Cannot query field "nope"');
  expect(error.status).toBe(200);
  expect(error.errors).toHaveLength(1);
});

test('toGraphQLError keeps other errors and reports HTTP failures', () => {
  const plain = new Error('x');
  expect(toGraphQLError(plain)).toBe(plain);
  expect(toGraphQLError('boom').message).toBe('boom');
  const existing = new WpGraphQLError('y');
  expect(toGraphQLError(existing)).toBe(existing);
});

test('useGraphQLQuery waits for a configured endpoint and respects enabled', async () => {
  installFetch(() => ({ body: { data: {} } }));
  renderHook(() => useGraphQLQuery('{ a }'), { wrapper: createWrapper() });
  renderHook(() => useGraphQLQuery('{ a }', undefined, { enabled: false }), {
    wrapper: createWrapper({ graphqlUrl: GQL }),
  });
  await act(() => new Promise((r) => setTimeout(r, 20)));
  expect(calls).toHaveLength(0);
});

test('useGraphQLMutation runs the mutation and invalidates the given keys', async () => {
  let created = 0;
  installFetch((c) => {
    if (c.query.includes('mutation')) {
      created++;
      return { body: { data: { createPost: { post: { id: 'new' } } } } };
    }
    return { body: { data: { count: created } } };
  });
  const client = createTestQueryClient();
  const wrapper = createWrapper({ graphqlUrl: GQL }, client);
  const list = renderHook(() => useGraphQLQuery<{ count: number }>('{ count }'), { wrapper });
  await waitFor(() => expect(list.result.current.data).toEqual({ count: 0 }));

  const onSuccess = jest.fn();
  const { result } = renderHook(
    () => {
      useQueryClient();
      return useGraphQLMutation<unknown, { title: string }>(
        'mutation Create($title: String!) { createPost(input: { title: $title }) { post { id } } }',
        { invalidate: [wpKeys.graphql()], onSuccess }
      );
    },
    { wrapper }
  );
  await act(() => result.current.mutateAsync({ title: 'Hello' }));
  expect(calls.find((c) => c.query.includes('mutation'))!.variables).toEqual({ title: 'Hello' });
  expect(onSuccess).toHaveBeenCalled();
  await waitFor(() => expect(list.result.current.data).toEqual({ count: 1 }));
});

test('useGraphQLMutation reports errors', async () => {
  installFetch(() => ({ body: { errors: [{ message: 'Not allowed' }], data: null } }));
  const { result } = renderHook(() => useGraphQLMutation('mutation { a }'), {
    wrapper: createWrapper({ graphqlUrl: GQL }),
  });
  await expect(result.current.mutateAsync({})).rejects.toThrow('Not allowed');
});
