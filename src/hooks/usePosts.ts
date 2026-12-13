import { keepPreviousData, useQuery, UseQueryOptions } from '@tanstack/react-query';
import { WpPost } from '@models/post';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';

interface PostsPage {
  posts: WpPost[];
  totalPages?: number;
  totalItems?: number;
}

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
    queryKey: ['wp-posts', params],
    queryFn: async () => {
      const response = await client.getWithMeta<WpPost[]>('/wp/v2/posts', {
        ...params,
        _embed: true,
      });
      return {
        posts: response.data,
        totalPages: response.totalPages,
        totalItems: response.total,
      };
    },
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
