import { useQuery } from '@tanstack/react-query';
import { WpPost } from '@models/post'; // WP pages are post type
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { pagesQuery } from '@queries';

export const usePages = (params?: Record<string, any>) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  return useQuery<WpPost[], Error>({
    ...pagesQuery(client, params),
    enabled: !!restUrl,
  });
};
