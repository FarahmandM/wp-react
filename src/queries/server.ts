import type { QueryClient } from '@tanstack/react-query';
import { WpRestClient } from '@api/WpRestClient';
import type { WpConfig } from '@models/config';
import type { WpPost } from '@models/post';
import {
  categoriesQuery,
  collectionQuery,
  infinitePostsQuery,
  itemBySlugQuery,
  pageBySlugQuery,
  pagesQuery,
  postBySlugQuery,
  postQuery,
  postsQuery,
  rankMathSeoQuery,
} from './index';
import type { WpSeo } from '@models/seo';

type Params = Record<string, any> | undefined;

/** A client or a config to build one from. */
export type ClientSource = WpRestClient | WpConfig;

const toClient = (source: ClientSource): WpRestClient =>
  source instanceof WpRestClient ? source : WpRestClient.fromConfig(source);

/**
 * A REST client for server code (Next.js, Remix, Astro, scripts). It never uses the shared
 * token storage; pass `applicationPassword` to read drafts or private content.
 */
export const createServerClient = (config: WpConfig): WpRestClient =>
  WpRestClient.fromConfig(config);

/*
 * Prefetch helpers fill a QueryClient on the server with the same query keys the hooks use,
 * so after `dehydrate(queryClient)` the hooks render the data without a second request.
 */

export const prefetchPosts = (qc: QueryClient, source: ClientSource, params?: Params) =>
  qc.prefetchQuery(postsQuery(toClient(source), params));

export const prefetchPost = (qc: QueryClient, source: ClientSource, id: number) =>
  qc.prefetchQuery(postQuery(toClient(source), id));

export const prefetchPages = (qc: QueryClient, source: ClientSource, params?: Params) =>
  qc.prefetchQuery(pagesQuery(toClient(source), params));

export const prefetchCategories = (qc: QueryClient, source: ClientSource, params?: Params) =>
  qc.prefetchQuery(categoriesQuery(toClient(source), params));

export const prefetchInfinitePosts = (qc: QueryClient, source: ClientSource, params?: Params) =>
  qc.prefetchInfiniteQuery(infinitePostsQuery(toClient(source), params));

export const prefetchCollection = (
  qc: QueryClient,
  source: ClientSource,
  restBase: string,
  params?: Params,
  namespace?: string
) => qc.prefetchQuery(collectionQuery(toClient(source), restBase, params, namespace));

/**
 * Fetches a post by slug into the cache and returns it (`null` if not found), so a route
 * can return its 404 and build metadata from the same request.
 */
export const fetchPostBySlug = (
  qc: QueryClient,
  source: ClientSource,
  slug: string,
  params?: Params
): Promise<WpPost | null> => qc.fetchQuery(postBySlugQuery(toClient(source), slug, params));

/** Like `fetchPostBySlug`, for pages. */
export const fetchPageBySlug = (
  qc: QueryClient,
  source: ClientSource,
  slug: string,
  params?: Params
): Promise<WpPost | null> => qc.fetchQuery(pageBySlugQuery(toClient(source), slug, params));

/** Like `fetchPostBySlug`, for any post type. */
export const fetchItemBySlug = <T = WpPost>(
  qc: QueryClient,
  source: ClientSource,
  restBase: string,
  slug: string,
  params?: Params,
  namespace?: string
): Promise<T | null> =>
  qc.fetchQuery(itemBySlugQuery<T>(toClient(source), restBase, slug, params, namespace));

export const prefetchPostBySlug = (
  qc: QueryClient,
  source: ClientSource,
  slug: string,
  params?: Params
) => qc.prefetchQuery(postBySlugQuery(toClient(source), slug, params));

export const prefetchPageBySlug = (
  qc: QueryClient,
  source: ClientSource,
  slug: string,
  params?: Params
) => qc.prefetchQuery(pageBySlugQuery(toClient(source), slug, params));

/** SEO metadata from Rank Math's headless endpoint, for `generateMetadata()` and the like. */
export const fetchRankMathSeo = (
  qc: QueryClient,
  source: ClientSource,
  url: string
): Promise<WpSeo> => qc.fetchQuery(rankMathSeoQuery(toClient(source), url));
