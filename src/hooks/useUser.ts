import { useQuery } from '@tanstack/react-query';
import { WpUser } from '@models/user';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';

export const useUser = (id: number) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();
  const validId = Number.isSafeInteger(id) && id > 0;

  const query = useQuery<WpUser, Error>({
    queryKey: ['wp-user', id],
    queryFn: () => client.get<WpUser>(`/wp/v2/users/${id}`),
    enabled: validId && !!restUrl,
  });

  return {
    user: query.data,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
};
