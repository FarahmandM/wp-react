import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { WpComment, WpCreateCommentInput } from '@models/comment';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { commentsQuery, isValidId, wpKeys } from '@queries';

/** Approved comments of a post, e.g. `useComments(post.id, { per_page: 50, order: 'asc' })`. */
export const useComments = (postId: number | undefined, params?: Record<string, any>) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();

  const query = useQuery({
    ...commentsQuery(client, postId ?? 0, params),
    enabled: isValidId(postId) && !!restUrl,
  });

  return {
    comments: query.data?.items ?? [],
    totalItems: query.data?.totalItems,
    totalPages: query.data?.totalPages,
    isLoading: query.isLoading,
    error: query.error ?? null,
    refetch: query.refetch,
  };
};

/**
 * Posts a comment. The result's `status` tells whether it is visible (`approved`) or waits for
 * moderation (`hold`); it is not inserted into the list before the server accepts it.
 */
export const useCreateComment = () => {
  const client = useRestClient();
  const qc = useQueryClient();

  return useMutation<WpComment, Error, WpCreateCommentInput>({
    mutationFn: (input) => {
      if (!isValidId(input.post)) throw new Error('wp-react: invalid post id');
      if (!input.content?.trim()) throw new Error('wp-react: comment content is empty');
      return client.post<WpComment>('/wp/v2/comments', input);
    },
    onSuccess: (comment) => qc.invalidateQueries({ queryKey: wpKeys.comments(comment.post) }),
  });
};
