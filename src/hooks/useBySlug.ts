import { useQuery, UseQueryOptions } from '@tanstack/react-query';
import { WpPost } from '@models/post';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { itemBySlugQuery } from '@queries';

type Options<T> = Partial<UseQueryOptions<T | null, Error>> & {
  /** Extra query params, e.g. `{ status: 'publish' }` or `{ _fields: 'id,title' }`. */
  params?: Record<string, any>;
  /** REST namespace for plugin types. Default `wp/v2`. */
  namespace?: string;
};

export interface UseBySlugResult<T> {
  /** The item, `null` if no item has this slug, `undefined` while loading. */
  data: T | null | undefined;
  /** True once loaded and nothing matched: render your 404. */
  isNotFound: boolean;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Fetches one item of any post type by its slug, e.g. `useItemBySlug<Product>('products', slug)`.
 */
export function useItemBySlug<T = WpPost>(
  restBase: string,
  slug: string | undefined | null,
  { params, namespace = 'wp/v2', ...opts }: Options<T> = {}
): UseBySlugResult<T> {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  const query = useQuery<T | null, Error>({
    ...itemBySlugQuery<T>(client, restBase, slug || '', params, namespace),
    enabled: !!slug && !!restUrl,
    ...opts,
  });

  return {
    data: query.data,
    isNotFound: query.isSuccess && query.data === null,
    isLoading: query.isLoading,
    error: query.error ?? null,
    refetch: query.refetch,
  };
}

/** Fetches a post by slug (e.g. from the URL `/blog/:slug`). */
export const usePostBySlug = (slug: string | undefined | null, options?: Options<WpPost>) =>
  useItemBySlug<WpPost>('posts', slug, options);

/** Fetches a page by slug. */
export const usePageBySlug = (slug: string | undefined | null, options?: Options<WpPost>) =>
  useItemBySlug<WpPost>('pages', slug, options);
