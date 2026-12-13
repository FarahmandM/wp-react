import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import type { WpPost } from '@models/post';
import { useRestClient } from '@components/providers/WpConfigProvider';
import { assertRestPath, isValidId, wpKeys } from '@queries';

/** Fields accepted when creating or updating a post. Strings are raw (WordPress renders them). */
export interface WpPostInput {
  title?: string;
  content?: string;
  excerpt?: string;
  status?: 'publish' | 'future' | 'draft' | 'pending' | 'private' | (string & {});
  slug?: string;
  date?: string;
  author?: number;
  featured_media?: number;
  categories?: number[];
  tags?: number[];
  meta?: Record<string, unknown>;
  [key: string]: unknown;
}

interface MutationOptions {
  /** Rest base of the post type, e.g. `pages` or a custom type. Default `posts`. */
  postType?: string;
}

const restPath = (postType: string, id?: number) => {
  assertRestPath(postType, 'restBase');
  return id === undefined ? `/wp/v2/${postType}` : `/wp/v2/${postType}/${id}`;
};

/** List keys whose cached data should be refreshed after a write to `postType`. */
const listKeys = (postType: string): QueryKey[] =>
  postType === 'posts'
    ? [wpKeys.posts(), wpKeys.postsInfinite(), wpKeys.collection('wp/v2', 'posts')]
    : postType === 'pages'
      ? [wpKeys.pages(), wpKeys.collection('wp/v2', 'pages')]
      : [wpKeys.collection('wp/v2', postType)];

const singleKeys = (postType: string, id: number): QueryKey[] =>
  postType === 'posts'
    ? [wpKeys.post(id), wpKeys.item('wp/v2', 'posts', id)]
    : [wpKeys.item('wp/v2', postType, id)];

/** Creates a post (needs an authenticated user who can publish/edit). */
export const useCreatePost = ({ postType = 'posts' }: MutationOptions = {}) => {
  const client = useRestClient();
  const qc = useQueryClient();

  return useMutation<WpPost, Error, WpPostInput>({
    mutationFn: (input) => client.post<WpPost>(restPath(postType), input),
    onSuccess: async () => {
      await Promise.all(
        [...listKeys(postType), wpKeys.itemBySlug('wp/v2', postType)].map((queryKey) =>
          qc.invalidateQueries({ queryKey })
        )
      );
    },
  });
};

export interface UpdatePostVariables extends WpPostInput {
  id: number;
}

/**
 * Updates a post. The cached single post shows the new title/content/status at once
 * (optimistic update) and rolls back if the request fails.
 */
export const useUpdatePost = ({ postType = 'posts' }: MutationOptions = {}) => {
  const client = useRestClient();
  const qc = useQueryClient();

  return useMutation<WpPost, Error, UpdatePostVariables, { previous: Array<[QueryKey, unknown]> }>({
    mutationFn: ({ id, ...input }) => {
      if (!isValidId(id)) throw new Error('wp-react: invalid post id');
      return client.post<WpPost>(restPath(postType, id), input);
    },
    onMutate: async ({ id, ...input }) => {
      const previous: Array<[QueryKey, unknown]> = [];
      if (!isValidId(id)) return { previous };
      for (const queryKey of singleKeys(postType, id)) {
        await qc.cancelQueries({ queryKey });
        for (const [key, data] of qc.getQueriesData<WpPost>({ queryKey })) {
          if (!data) continue;
          previous.push([key, data]);
          qc.setQueryData<WpPost>(key, optimistic(data, input));
        }
      }
      return { previous };
    },
    onError: (_error, _vars, context) => {
      for (const [key, data] of context?.previous ?? []) qc.setQueryData(key, data);
    },
    onSuccess: (post) => {
      for (const queryKey of singleKeys(postType, post.id)) {
        for (const [key] of qc.getQueriesData<WpPost>({ queryKey })) {
          qc.setQueryData<WpPost>(key, (old) => (old ? { ...old, ...post } : post));
        }
      }
    },
    onSettled: async (_post, _error, { id }) => {
      const keys = [...listKeys(postType), wpKeys.itemBySlug('wp/v2', postType)];
      if (isValidId(id)) keys.push(...singleKeys(postType, id));
      await Promise.all(keys.map((queryKey) => qc.invalidateQueries({ queryKey })));
    },
  });
};

/** Applies raw input fields to a cached post. Rendered HTML is only replaced by the server. */
const optimistic = (post: WpPost, input: WpPostInput): WpPost => {
  const next: WpPost = { ...post };
  if (input.title !== undefined) next.title = { ...post.title, rendered: escapeText(input.title) };
  if (input.status !== undefined) next.status = input.status as WpPost['status'];
  if (input.slug !== undefined) next.slug = input.slug;
  return next;
};

/** The title is shown as HTML by WpPost, so the optimistic value is escaped text. */
const escapeText = (text: string) => text.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export interface DeletePostVariables {
  id: number;
  /** Delete permanently instead of moving to the trash. */
  force?: boolean;
}

/** Moves a post to the trash, or deletes it with `force: true`. */
export const useDeletePost = ({ postType = 'posts' }: MutationOptions = {}) => {
  const client = useRestClient();
  const qc = useQueryClient();

  return useMutation<unknown, Error, DeletePostVariables>({
    mutationFn: ({ id, force }) => {
      if (!isValidId(id)) throw new Error('wp-react: invalid post id');
      return client.delete(restPath(postType, id), force ? { params: { force: true } } : undefined);
    },
    onSuccess: async (_data, { id }) => {
      for (const queryKey of singleKeys(postType, id)) qc.removeQueries({ queryKey });
      await Promise.all(
        [...listKeys(postType), wpKeys.itemBySlug('wp/v2', postType)].map((queryKey) =>
          qc.invalidateQueries({ queryKey })
        )
      );
    },
  });
};
