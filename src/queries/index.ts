import type { WpRestClient } from '@api/WpRestClient';
import { toGraphQLError, type WpGraphQLClient } from '@api/WpGraphQLClient';
import type { RequestDocument, Variables } from 'graphql-request';
import type { WpPost } from '@models/post';
import type { WpTerm } from '@models/category';
import type { WpComment } from '@models/comment';
import type { WpMedia } from '@models/components/WpMedia';
import type { WpUser } from '@models/user';
import type { WpSeo } from '@models/seo';
import type { WpSearchResult } from '@models/search';
import { parseHeadHtml } from '@utils/seo';
import { decodeEntities } from '@utils/entities';
import { toPlainText } from '@utils/formatters';
import type { PreviewParams } from '@utils/preview';

/** A page of a collection, with WordPress's pagination totals. */
export interface WpPage<T> {
  items: T[];
  totalItems?: number;
  totalPages?: number;
}

export interface PostsPage {
  posts: WpPost[];
  totalPages?: number;
  totalItems?: number;
}

type Params = Record<string, any> | undefined;

const SEGMENT = /^[a-z0-9][a-z0-9_-]*$/i;

/**
 * Validates a REST namespace (`wp/v2`, `wc/v3`) or rest base (`posts`, `product_cat`), so a
 * value from a URL or user input can never change which endpoint is called.
 */
export const assertRestPath = (value: string, kind: 'namespace' | 'restBase'): string => {
  const parts = kind === 'namespace' ? value.split('/') : [value];
  if (!value || !parts.every((part) => SEGMENT.test(part))) {
    throw new Error(`wp-react: invalid REST ${kind} "${value}"`);
  }
  return value;
};

const endpoint = (namespace: string, restBase: string, id?: number) => {
  const path = `/${assertRestPath(namespace, 'namespace')}/${assertRestPath(restBase, 'restBase')}`;
  return id === undefined ? path : `${path}/${pathId(id)}`;
};

export const isValidId = (id: unknown): id is number =>
  typeof id === 'number' && Number.isSafeInteger(id) && id > 0;

/**
 * The id for a URL path. Route parameters are strings whatever the types say, and `../users/me`
 * would call another endpoint, on a server possibly with an application password.
 */
const pathId = (id: number): string => {
  const text = String(id);
  if (!/^[1-9]\d*$/.test(text)) throw new Error(`wp-react: invalid id "${text}"`);
  return text;
};

/**
 * WordPress reads `slug` as a list separated by commas and spaces, and ignores an empty list: it
 * would answer `/blog/,` with the newest post. Real slugs contain neither.
 */
const isSingleSlug = (slug: string): boolean => typeof slug === 'string' && /^[^\s,]+$/.test(slug);

/**
 * Query keys used by every wp-react hook. Use them to invalidate or prefetch data,
 * e.g. `queryClient.invalidateQueries({ queryKey: wpKeys.posts() })`.
 */
export const wpKeys = {
  posts: (params?: Params) => (params === undefined ? ['wp-posts'] : ['wp-posts', params]),
  postsInfinite: (params?: Params) =>
    params === undefined ? ['wp-posts-infinite'] : ['wp-posts-infinite', params],
  post: (id?: number) => (id === undefined ? ['wp-post'] : ['wp-post', id]),
  pages: (params?: Params) => (params === undefined ? ['wp-pages'] : ['wp-pages', params]),
  categories: (params?: Params) => ['wp-categories', params],
  media: (params?: Params) => ['wp-media', params],
  user: (id: number) => ['wp-user', id],
  collection: (namespace: string, restBase: string, params?: Params) =>
    params === undefined
      ? ['wp-collection', namespace, restBase]
      : ['wp-collection', namespace, restBase, params],
  item: (namespace: string, restBase: string, id?: number) =>
    id === undefined ? ['wp-item', namespace, restBase] : ['wp-item', namespace, restBase, id],
  itemBySlug: (namespace: string, restBase: string, slug?: string, params?: Params) =>
    slug === undefined
      ? ['wp-item-slug', namespace, restBase]
      : ['wp-item-slug', namespace, restBase, slug, params],
  graphql: (endpoint?: string, query?: string, variables?: Params) =>
    endpoint === undefined
      ? ['wp-graphql']
      : query === undefined
        ? ['wp-graphql', endpoint]
        : ['wp-graphql', endpoint, query, variables ?? null],
  search: (params?: Params) => (params === undefined ? ['wp-search'] : ['wp-search', params]),
  rankMathSeo: (url: string) => ['wp-rankmath-seo', url],
  preview: (id?: number, token?: string) =>
    id === undefined ? ['wp-preview'] : ['wp-preview', id, token],
  comments: (postId?: number, params?: Params) =>
    postId === undefined ? ['wp-comments'] : ['wp-comments', postId, params],
} as const;

/* -------------------------------------------------------------------------- */
/* Query definitions (shared by hooks and server-side prefetch helpers)       */
/* -------------------------------------------------------------------------- */

export const postsQuery = (client: WpRestClient, params?: Params) => ({
  queryKey: wpKeys.posts(params),
  queryFn: async (): Promise<PostsPage> => {
    const res = await client.getWithMeta<WpPost[]>('/wp/v2/posts', { ...params, _embed: true });
    return { posts: res.data, totalPages: res.totalPages, totalItems: res.total };
  },
});

export const postQuery = (client: WpRestClient, id: number) => ({
  queryKey: wpKeys.post(id),
  queryFn: async () => client.get<WpPost>(`/wp/v2/posts/${pathId(id)}`, { _embed: true }),
});

export const pagesQuery = (client: WpRestClient, params?: Params) => ({
  queryKey: wpKeys.pages(params),
  queryFn: () => client.get<WpPost[]>('/wp/v2/pages', params),
});

export const categoriesQuery = (client: WpRestClient, params?: Params) => ({
  queryKey: wpKeys.categories(params),
  queryFn: () => client.get<WpTerm[]>('/wp/v2/categories', params),
});

export const mediaQuery = (client: WpRestClient, params?: Params) => ({
  queryKey: wpKeys.media(params),
  queryFn: () => client.get<WpMedia[]>('/wp/v2/media', params),
});

export const userQuery = (client: WpRestClient, id: number) => ({
  queryKey: wpKeys.user(id),
  queryFn: async () => client.get<WpUser>(`/wp/v2/users/${pathId(id)}`),
});

export const collectionQuery = <T>(
  client: WpRestClient,
  restBase: string,
  params?: Params,
  namespace = 'wp/v2'
) => ({
  queryKey: wpKeys.collection(namespace, restBase, params),
  queryFn: async (): Promise<WpPage<T>> => {
    const res = await client.getWithMeta<T[]>(endpoint(namespace, restBase), params);
    return { items: res.data, totalItems: res.total, totalPages: res.totalPages };
  },
});

export const itemQuery = <T>(
  client: WpRestClient,
  restBase: string,
  id: number,
  params?: Params,
  namespace = 'wp/v2'
) => ({
  queryKey: [...wpKeys.item(namespace, restBase, id), params],
  queryFn: async () => client.get<T>(endpoint(namespace, restBase, id), params),
});

/**
 * Finds one item by slug. Resolves to `null` when nothing matches (render your 404 then),
 * so "not found" is not an error and is not retried.
 */
export const itemBySlugQuery = <T>(
  client: WpRestClient,
  restBase: string,
  slug: string,
  params?: Params,
  namespace = 'wp/v2'
) => ({
  queryKey: wpKeys.itemBySlug(namespace, restBase, slug, params),
  queryFn: async (): Promise<T | null> => {
    const path = endpoint(namespace, restBase);
    if (!isSingleSlug(slug)) return null;
    const items = await client.get<T[]>(path, {
      _embed: true,
      ...params,
      slug,
    });
    return Array.isArray(items) && items.length ? items[0] : null;
  },
});

export const postBySlugQuery = (client: WpRestClient, slug: string, params?: Params) =>
  itemBySlugQuery<WpPost>(client, 'posts', slug, params);

export const pageBySlugQuery = (client: WpRestClient, slug: string, params?: Params) =>
  itemBySlugQuery<WpPost>(client, 'pages', slug, params);

export const termsQuery = <T = WpTerm>(
  client: WpRestClient,
  taxonomy: string,
  params?: Params,
  namespace = 'wp/v2'
) => collectionQuery<T>(client, taxonomy, params, namespace);

export const commentsQuery = (client: WpRestClient, postId: number, params?: Params) => ({
  queryKey: wpKeys.comments(postId, params),
  queryFn: async (): Promise<WpPage<WpComment>> => {
    const res = await client.getWithMeta<WpComment[]>('/wp/v2/comments', {
      ...params,
      post: postId,
    });
    return { items: res.data, totalItems: res.total, totalPages: res.totalPages };
  },
});

export const infinitePostsQuery = (client: WpRestClient, params?: Params) => ({
  queryKey: wpKeys.postsInfinite(params),
  initialPageParam: 1,
  queryFn: async ({ pageParam }: { pageParam: number }): Promise<PostsPage & { page: number }> => {
    const res = await client.getWithMeta<WpPost[]>('/wp/v2/posts', {
      ...params,
      _embed: true,
      page: pageParam,
    });
    return {
      posts: res.data,
      totalPages: res.totalPages,
      totalItems: res.total,
      page: pageParam,
    };
  },
  getNextPageParam: (last: PostsPage & { page: number }) =>
    last.totalPages !== undefined && last.page < last.totalPages ? last.page + 1 : undefined,
});

/** Reads Rank Math's `getHead` endpoint for a URL and parses the tags it returns. */
export const rankMathSeoQuery = (client: WpRestClient, url: string) => ({
  queryKey: wpKeys.rankMathSeo(url),
  queryFn: async (): Promise<WpSeo> => {
    const res = await client.get<{ success?: boolean; head?: string }>('/rankmath/v1/getHead', {
      url,
    });
    if (!res || typeof res.head !== 'string') {
      throw new Error('wp-react: Rank Math returned no head for this URL');
    }
    return parseHeadHtml(res.head);
  },
});

/**
 * A post with its unpublished changes, from a WordPress preview link. The token in the link is the
 * only credential: the user's own token is not sent, so an old link cannot end their session.
 */
export const previewQuery = <T = WpPost>(client: WpRestClient, { id, token }: PreviewParams) => ({
  queryKey: wpKeys.preview(id, token),
  queryFn: async (): Promise<T> => {
    if (!isValidId(id)) throw new Error('wp-react: invalid preview id');
    return client.get<T>(
      `/wp-react/v1/preview/${id}`,
      { _embed: true, token },
      { skipAuth: true, skipAuthRefresh: true }
    );
  },
  staleTime: 0, // editors expect to see what they just saved
});

export type WpSearchType = 'post' | 'term' | 'post-format';

const SEARCH_TYPES: WpSearchType[] = ['post', 'term', 'post-format'];

/**
 * Searches the site through `/wp/v2/search`, which covers every searchable post type
 * (`type: 'post'`), or terms (`type: 'term'`).
 */
export const searchQuery = (
  client: WpRestClient,
  term: string,
  params: { type?: WpSearchType; subtype?: string | string[] } & Record<string, any> = {}
) => {
  const { type = 'post', subtype, ...rest } = params;
  const subtypes = subtype === undefined ? undefined : Array.isArray(subtype) ? subtype : [subtype];
  const query = {
    ...rest,
    search: term,
    type,
    ...(subtypes ? { subtype: subtypes.join(',') } : {}),
  };
  return {
    queryKey: wpKeys.search(query),
    queryFn: async (): Promise<WpPage<WpSearchResult>> => {
      if (!SEARCH_TYPES.includes(type)) throw new Error(`wp-react: invalid search type "${type}"`);
      subtypes?.forEach((s) => s === 'any' || assertRestPath(s, 'restBase'));
      const res = await client.getWithMeta<WpSearchResult[]>('/wp/v2/search', query);
      // WordPress sends titles as HTML (`Tom &#038; Jerry&#8217;s`); return plain text.
      const items = (Array.isArray(res.data) ? res.data : []).map((item) => ({
        ...item,
        title: typeof item.title === 'string' ? decodeEntities(toPlainText(item.title)) : '',
      }));
      return { items, totalItems: res.total, totalPages: res.totalPages };
    },
  };
};

/** The text of a GraphQL document, used in query keys. */
export const graphqlSource = (document: RequestDocument): string => {
  if (typeof document === 'string') return document.trim();
  const body = (document as { loc?: { source?: { body?: string } } }).loc?.source?.body;
  return (body ?? JSON.stringify(document)).trim();
};

/** Any WPGraphQL query, keyed by endpoint, query text and variables. */
export const graphqlQuery = <T>(
  client: WpGraphQLClient,
  query: RequestDocument,
  variables?: Variables
) => ({
  queryKey: wpKeys.graphql(client.endpoint, graphqlSource(query), variables as Params),
  queryFn: async ({ signal }: { signal?: AbortSignal }): Promise<T> => {
    try {
      return await client.request<T>(query, variables, { signal });
    } catch (error) {
      throw toGraphQLError(error);
    }
  },
});
