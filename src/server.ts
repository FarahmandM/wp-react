/**
 * `wp-react/server`: everything that works without React, for server code such as Next.js
 * server components and `generateMetadata()`, Remix loaders, Astro pages and scripts.
 * It does not import React, so it can run where React's client APIs are unavailable.
 */
export { WpRestClient, WpApiError } from './api/WpRestClient';
export type { WpRestConfig, WpRequestConfig } from './api/WpRestClient';
export { WpGraphQLClient, WpGraphQLError, toGraphQLError } from './api/WpGraphQLClient';
export type { WpGraphQLConfig, WpGraphQLRequestOptions } from './api/WpGraphQLClient';
export * from './queries';
export * from './queries/server';
export {
  decodeEntities,
  getSeo,
  parseHeadHtml,
  serializeJsonLd,
  toNextMetadata,
} from './utils/seo';
export type { NextMetadataLike } from './utils/seo';
export { applicationPasswordHeader } from './utils/auth';
export type { ApplicationPassword } from './utils/auth';
export { sanitizeHtml, safeUrl } from './utils/sanitize';
export { formatDate, toPlainText, truncate } from './utils/formatters';
export type { WpPost } from './types/post';
export type { WpTerm, WpCategory } from './types/category';
export type { WpComment, WpCreateCommentInput } from './types/comment';
export type { WpSeo, WpSeoImage, YoastHeadJson } from './types/seo';
export type { WpConfig } from './types/config';
export type { WpUser } from './types/user';
export type { WpSearchResult } from './types/search';
export type { WpBlock } from './types/blocks';
export { parseBlocks, normalizeBlocks, blockToHtml, getPostBlocks } from './utils/blocks';
export { createRevalidateHandler } from './utils/revalidate';
export type { RevalidateHandlerOptions, WpContentChange } from './utils/revalidate';
export { getPreviewParams } from './utils/preview';
export type { PreviewParams, PreviewSource } from './utils/preview';
export { getImageSrcSet, getImageSize, getImageCandidates } from './utils/images';
