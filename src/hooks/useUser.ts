import { useQuery } from '@tanstack/react-query';
import { WpUser } from '@models/user';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { isValidId, userQuery } from '@queries';

export const useUser = (id: number) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  const query = useQuery<WpUser, Error>({
    ...userQuery(client, id),
    enabled: isValidId(id) && !!restUrl,
  });

  return {
    user: query.data,
    isLoading: query.isLoading,
    error: query.error,
    refetch: query.refetch,
  };
};
