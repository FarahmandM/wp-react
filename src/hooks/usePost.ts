import { useQuery } from '@tanstack/react-query';
import { WpPost } from '@models/post';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';

export const usePost = (id: number) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();
  const validId = Number.isSafeInteger(id) && id > 0;

  return useQuery<WpPost, Error>({
    queryKey: ['wp-post', id],
    queryFn: () => client.get<WpPost>(`/wp/v2/posts/${id}`, { _embed: true }),
    enabled: validId && !!restUrl,
  });
};
