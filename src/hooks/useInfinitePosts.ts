import { useInfiniteQuery } from '@tanstack/react-query';
import { WpPost } from '@models/post';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { infinitePostsQuery } from '@queries';

export interface UseInfinitePostsResult {
  /** All loaded posts, in order. */
  posts: WpPost[];
  totalItems?: number;
  totalPages?: number;
  fetchNextPage: () => void;
  hasNextPage: boolean;
  isFetchingNextPage: boolean;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Posts for "Load more" buttons and infinite scroll. Pass `per_page` and any filters in
 * `params`; `page` is managed for you.
 */
export const useInfinitePosts = (params?: Record<string, any>): UseInfinitePostsResult => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  const query = useInfiniteQuery({
    ...infinitePostsQuery(client, params),
    enabled: !!restUrl,
  });

  const pages = query.data?.pages ?? [];
  const last = pages[pages.length - 1];

  return {
    posts: pages.flatMap((p) => p.posts),
    totalItems: last?.totalItems,
    totalPages: last?.totalPages,
    fetchNextPage: () => {
      if (query.hasNextPage && !query.isFetchingNextPage) void query.fetchNextPage();
    },
    hasNextPage: query.hasNextPage,
    isFetchingNextPage: query.isFetchingNextPage,
    isLoading: query.isLoading,
    error: query.error ?? null,
    refetch: query.refetch,
  };
};
