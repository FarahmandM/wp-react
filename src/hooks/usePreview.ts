import { useQuery } from '@tanstack/react-query';
import type { WpPost } from '@models/post';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { getPreviewParams, type PreviewSource } from '@utils/preview';
import { previewQuery } from '@queries';

export interface UsePreviewResult<T> {
  /** The post with its unpublished changes. */
  post: T | undefined;
  isLoading: boolean;
  /** The URL has no (valid) preview parameters: render your 404. */
  isInvalid: boolean;
  /** The link is too old: the editor has to click Preview in WordPress again. */
  isExpired: boolean;
  error: Error | null;
  refetch: () => void;
}

/**
 * Loads the post of a WordPress preview link, e.g. `usePreview(window.location.search)`. No login
 * is needed. The preview is loaded again when the editor returns to the tab. WordPress needs the
 * snippet from the docs: https://wp-react.js.org/docs/previews
 */
export function usePreview<T = WpPost>(source: PreviewSource): UsePreviewResult<T> {
  const { restUrl } = useWpConfig();
  const client = useRestClient();
  const params = getPreviewParams(source);

  const query = useQuery<T, Error>({
    ...previewQuery<T>(client, params ?? { id: 0, token: '' }),
    enabled: !!params && !!restUrl,
    refetchOnWindowFocus: true,
  });

  const code = (query.error as { code?: string } | null)?.code;
  return {
    post: query.data,
    isLoading: query.isLoading,
    isInvalid: !params || code === 'wp_react_preview_invalid',
    isExpired: code === 'wp_react_preview_expired',
    error: query.error ?? null,
    refetch: query.refetch,
  };
}
