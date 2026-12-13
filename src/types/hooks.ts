import type { WpPost, WpCategory, WpMedia } from '.';

export type { AuthContextValue as UseAuthResult } from '@components/providers/WpAuthProvider';

export interface UsePostsResult {
  posts: WpPost[];
  totalPages?: number;
  totalItems?: number;
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export interface UseCategoriesResult {
  categories: WpCategory[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}

export interface UseMediaResult {
  media: WpMedia[];
  isLoading: boolean;
  error: Error | null;
  refetch: () => void;
}
