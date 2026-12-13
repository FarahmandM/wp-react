import { keepPreviousData, useQuery, UseQueryOptions } from '@tanstack/react-query';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { postsQuery, type PostsPage } from '@queries';

interface UsePostsResult extends PostsPage {
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export const usePosts = (
  params?: Record<string, any>,
  opts?: Partial<UseQueryOptions<PostsPage, Error>>
): UsePostsResult => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  const query = useQuery<PostsPage, Error>({
    ...postsQuery(client, params),
    enabled: !!restUrl,
    placeholderData: keepPreviousData,
    ...opts,
  });

  return {
    posts: query.data?.posts ?? [],
    totalPages: query.data?.totalPages,
    totalItems: query.data?.totalItems,
    isLoading: query.isLoading,
    error: query.error ?? null,
    refetch: query.refetch,
  };
};
