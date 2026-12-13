import { keepPreviousData, useQuery, UseQueryOptions } from '@tanstack/react-query';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import type { WpTerm } from '@models/category';
import { collectionQuery, isValidId, itemQuery, termsQuery, type WpPage } from '@queries';

type CollectionOptions<T> = Partial<UseQueryOptions<WpPage<T>, Error>> & {
  /** REST namespace for plugin types (e.g. `wc/v3`). Default `wp/v2`. */
  namespace?: string;
};

export interface UseCollectionResult<T> extends WpPage<T> {
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

const toResult = <T>(query: {
  data?: WpPage<T>;
  isLoading: boolean;
  error: Error | null;
  refetch: () => unknown;
}): UseCollectionResult<T> => ({
  items: query.data?.items ?? [],
  totalItems: query.data?.totalItems,
  totalPages: query.data?.totalPages,
  isLoading: query.isLoading,
  error: query.error ?? null,
  refetch: () => void query.refetch(),
});

/**
 * Lists any post type by its REST base, e.g. `useCollection<Product>('products', { per_page: 12 })`
 * for a custom post type registered with `show_in_rest`.
 */
export function useCollection<T = Record<string, unknown>>(
  restBase: string,
  params?: Record<string, any>,
  { namespace = 'wp/v2', ...opts }: CollectionOptions<T> = {}
): UseCollectionResult<T> {
  const { restUrl } = useWpConfig();
  const client = useRestClient();
  return toResult(
    useQuery<WpPage<T>, Error>({
      ...collectionQuery<T>(client, restBase, params, namespace),
      enabled: !!restUrl,
      placeholderData: keepPreviousData,
      ...opts,
    })
  );
}

/** Fetches one item of any post type by ID, e.g. `useCollectionItem<Product>('products', 12)`. */
export function useCollectionItem<T = Record<string, unknown>>(
  restBase: string,
  id: number | undefined | null,
  {
    namespace = 'wp/v2',
    params,
    ...opts
  }: Partial<UseQueryOptions<T, Error>> & { namespace?: string; params?: Record<string, any> } = {}
) {
  const { restUrl } = useWpConfig();
  const client = useRestClient();
  return useQuery<T, Error>({
    ...itemQuery<T>(client, restBase, id ?? 0, params, namespace),
    enabled: isValidId(id) && !!restUrl,
    ...opts,
  });
}

/**
 * Lists the terms of any taxonomy by its REST base: `useTerms('tags')`, or a custom taxonomy
 * such as `useTerms('genre', { hide_empty: true })`.
 */
export function useTerms<T = WpTerm>(
  taxonomy: string,
  params?: Record<string, any>,
  { namespace = 'wp/v2', ...opts }: CollectionOptions<T> = {}
): UseCollectionResult<T> {
  const { restUrl } = useWpConfig();
  const client = useRestClient();
  return toResult(
    useQuery<WpPage<T>, Error>({
      ...termsQuery<T>(client, taxonomy, params, namespace),
      enabled: !!restUrl,
      ...opts,
    })
  );
}
