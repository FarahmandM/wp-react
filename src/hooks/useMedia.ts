import { useQuery } from '@tanstack/react-query';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { WpMedia } from '@models/components/WpMedia';
import { mediaQuery } from '@queries';

export const useMedia = (params?: Record<string, any>) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  return useQuery<WpMedia[], Error>({
    ...mediaQuery(client, params),
    enabled: !!restUrl,
  });
};
