import { useQuery } from '@tanstack/react-query';
import { useGraphQLClient } from '@api/WpGraphQLClient';
import { useWpConfig } from '@components/providers/WpConfigProvider';
import { PostFragment } from '@models/api/graphql/fragments';
import { WpGraphQLQueryPosts } from '@models/api/graphql/queries';

const ALL_POSTS_QUERY = `
  ${PostFragment}
  query AllPosts {
    posts {
      nodes {
        ...PostFragment
      }
    }
  }
`;

export const useGraphQLPosts = () => {
  const { graphqlUrl } = useWpConfig();
  const client = useGraphQLClient();

  return useQuery({
    queryKey: ['graphql-posts', graphqlUrl],
    queryFn: async () => {
      const data = await client.request<WpGraphQLQueryPosts>(ALL_POSTS_QUERY);
      return data.posts.nodes;
    },
    enabled: !!graphqlUrl,
  });
};
