import { useQuery } from '@tanstack/react-query';
import { WpCategory } from '@models/category';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';

export const useCategories = (params?: Record<string, any>) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  const query = useQuery<WpCategory[], Error>({
    queryKey: ['wp-categories', params],
    queryFn: () => client.get<WpCategory[]>('/wp/v2/categories', params),
    enabled: !!restUrl,
  });

  return {
    categories: query.data ?? [],
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
};
