import { useQuery } from '@tanstack/react-query';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { WpMedia } from '@models/components/WpMedia';

export const useMedia = (params?: Record<string, any>) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  return useQuery<WpMedia[], Error>({
    queryKey: ['wp-media', params],
    queryFn: () => client.get<WpMedia[]>('/wp/v2/media', params),
    enabled: !!restUrl,
  });
};
