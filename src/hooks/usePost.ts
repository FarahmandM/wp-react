import { useQuery } from '@tanstack/react-query';
import { WpPost } from '@models/post';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { isValidId, postQuery } from '@queries';

export const usePost = (id: number) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  return useQuery<WpPost, Error>({
    ...postQuery(client, id),
    enabled: isValidId(id) && !!restUrl,
  });
};
