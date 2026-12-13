import { useQuery } from '@tanstack/react-query';
import { WpPost } from '@models/post'; // WP pages are post type
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';

export const usePages = (params?: Record<string, any>) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  return useQuery<WpPost[], Error>({
    queryKey: ['wp-pages', params],
    queryFn: () => client.get<WpPost[]>('/wp/v2/pages', params),
    enabled: !!restUrl,
  });
};
