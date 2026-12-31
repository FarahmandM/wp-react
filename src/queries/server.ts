import type { QueryClient } from '@tanstack/react-query';
import { WpRestClient } from '@api/WpRestClient';
import { WpGraphQLClient } from '@api/WpGraphQLClient';
import type { RequestDocument, Variables } from 'graphql-request';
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
  previewQuery,
  rankMathSeoQuery,
  graphqlQuery,
  searchQuery,
  type WpSearchType,
} from './index';
import type { WpPage } from './index';
import type { WpSearchResult } from '@models/search';
import type { WpSeo } from '@models/seo';
import type { PreviewParams } from '@utils/preview';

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

/**
 * Loads the post of a WordPress preview link (see `getPreviewParams`) with its unpublished
 * changes. Throws a `WpApiError` with status 403 if the link is invalid or expired.
 */
export const fetchPreview = <T = WpPost>(
  qc: QueryClient,
  source: ClientSource,
  params: PreviewParams
): Promise<T> => qc.fetchQuery(previewQuery<T>(toClient(source), params));

/** SEO metadata from Rank Math's headless endpoint, for `generateMetadata()` and the like. */
export const fetchRankMathSeo = (
  qc: QueryClient,
  source: ClientSource,
  url: string
): Promise<WpSeo> => qc.fetchQuery(rankMathSeoQuery(toClient(source), url));

/** Search results for a server-rendered search page, with the same key as `useSearch`. */
export const fetchSearch = (
  qc: QueryClient,
  source: ClientSource,
  term: string,
  params?: { type?: WpSearchType; subtype?: string | string[] } & Record<string, any>
): Promise<WpPage<WpSearchResult>> =>
  qc.fetchQuery(searchQuery(toClient(source), term.trim(), params));

/** A GraphQL client or a config to build one from. */
export type GraphQLClientSource = WpGraphQLClient | WpConfig;

const toGraphQLClient = (source: GraphQLClientSource): WpGraphQLClient =>
  source instanceof WpGraphQLClient ? source : WpGraphQLClient.fromConfig(source);

/** Runs a WPGraphQL query on the server and caches it under the key `useGraphQLQuery` uses. */
export const fetchGraphQLQuery = <T = unknown>(
  qc: QueryClient,
  source: GraphQLClientSource,
  query: RequestDocument,
  variables?: Variables
): Promise<T> => qc.fetchQuery(graphqlQuery<T>(toGraphQLClient(source), query, variables));

/** Like `fetchGraphQLQuery`, without returning the data or throwing on failure. */
export const prefetchGraphQLQuery = (
  qc: QueryClient,
  source: GraphQLClientSource,
  query: RequestDocument,
  variables?: Variables
) => qc.prefetchQuery(graphqlQuery(toGraphQLClient(source), query, variables));
