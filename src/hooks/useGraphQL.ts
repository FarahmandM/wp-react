import { useMemo } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
  type UseMutationOptions,
  type UseQueryOptions,
} from '@tanstack/react-query';
import type { RequestDocument, Variables } from 'graphql-request';
import { WpGraphQLClient } from '@api/WpGraphQLClient';
import { useWpConfig } from '@components/providers/WpConfigProvider';
import { graphqlQuery, graphqlSource } from '@queries';

/** GraphQL client built from the nearest `WpConfigProvider` (falls back to the global config). */
export const useGraphQLClient = (): WpGraphQLClient => {
  const config = useWpConfig();
  return useMemo(() => WpGraphQLClient.fromConfig(config), [config]);
};

export type UseGraphQLQueryOptions<TData, TSelected = TData> = Omit<
  UseQueryOptions<TData, Error, TSelected>,
  'queryKey' | 'queryFn'
>;

/**
 * Runs any WPGraphQL query, cached by query text and variables:
 *
 * ```ts
 * const { data } = useGraphQLQuery<{ menu: Menu }>(MENU_QUERY, { id: 'primary' });
 * ```
 *
 * `query` is a string or a parsed document (e.g. from `gql`). Errors are `WpGraphQLError`s whose
 * message is the first GraphQL error.
 */
export function useGraphQLQuery<
  TData = unknown,
  TVariables extends Variables = Variables,
  TSelected = TData,
>(
  query: RequestDocument,
  variables?: TVariables,
  options: UseGraphQLQueryOptions<TData, TSelected> = {}
) {
  const { graphqlUrl } = useWpConfig();
  const client = useGraphQLClient();
  return useQuery<TData, Error, TSelected>({
    ...graphqlQuery<TData>(client, query, variables),
    ...options,
    enabled: !!graphqlUrl && (options.enabled ?? true),
  });
}

export interface UseGraphQLMutationOptions<TData, TVariables> extends Omit<
  UseMutationOptions<TData, Error, TVariables>,
  'mutationFn'
> {
  /** Query keys to refetch after success, e.g. `[wpKeys.graphql()]` for every GraphQL query. */
  invalidate?: QueryKey[];
}

/**
 * Runs a WPGraphQL mutation (needs an authenticated user for most mutations):
 *
 * ```ts
 * const createPost = useGraphQLMutation<CreatePostResult, { title: string }>(CREATE_POST, {
 *   invalidate: [wpKeys.graphql()],
 * });
 * createPost.mutate({ title: 'Hello' });
 * ```
 */
export function useGraphQLMutation<TData = unknown, TVariables extends Variables = Variables>(
  mutation: RequestDocument,
  { invalidate, onSuccess, ...options }: UseGraphQLMutationOptions<TData, TVariables> = {}
) {
  const client = useGraphQLClient();
  const queryClient = useQueryClient();
  const source = graphqlSource(mutation);
  return useMutation<TData, Error, TVariables>({
    mutationKey: ['wp-graphql-mutation', source],
    ...options,
    mutationFn: (variables) => graphqlQuery<TData>(client, mutation, variables).queryFn({}),
    onSuccess: async (...args) => {
      if (invalidate?.length) {
        await Promise.all(
          invalidate.map((queryKey) => queryClient.invalidateQueries({ queryKey }))
        );
      }
      await (onSuccess as ((...a: typeof args) => unknown) | undefined)?.(...args);
    },
  });
}
