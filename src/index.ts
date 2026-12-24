export * from './core';
export * from './api';
export * from './utils';

export { WpPost } from './components/WpPost';
export { WpMenu, describeMenuError } from './components/WpMenu';
export { WpImage } from './components/WpImage';
export type { WpImageProps } from './components/WpImage';
export { ErrorBoundary } from './components/ErrorBoundary';
export { WpSeo } from './components/WpSeo';
export { WpBlocks } from './components/WpBlocks';
export type { WpBlocksProps, WpBlockComponent, WpBlockComponentProps } from './components/WpBlocks';
export type { WpSeoProps } from './components/WpSeo';
export { WpConfigProvider, useRestClient } from './components/providers/WpConfigProvider';
export { WpAuthProvider } from './components/providers/WpAuthProvider';
export type { AuthContextValue, LoginCredentials } from './components/providers/WpAuthProvider';
export { ReactQueryProvider, createWpQueryClient } from './components/providers/ReactQueryProvider';

export * from './hooks';
export * from './queries';
export * from './queries/server';

export type { WpPost as WpPostType } from './types/post';
export type { WpUser } from './types/user';
export type { WpCategory, WpTerm } from './types/category';
export type { WpComment, WpCreateCommentInput } from './types/comment';
export type { WpSearchResult } from './types/search';
export type { WpBlock } from './types/blocks';
export type { WpSeo as WpSeoData, WpSeoImage, YoastHeadJson } from './types/seo';
export type { WpConfig } from './types/config';
export type { WpMedia, WpMediaSize } from './types/components/WpMedia';
export type {
  WpMenuProps,
  MenuItem,
  MenuTreeItem,
  Menu,
  WpMenuErrorInfo,
  WpMenuErrorReason,
} from './types/components/WpMenu';
export type { WpPostProps } from './types/components/WpPost';
export type {
  UseAuthResult,
  UsePostsResult,
  UseCategoriesResult,
  UseMediaResult,
} from './types/hooks';
