import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { WpPost } from '@models/post';
import type { WpSeo } from '@models/seo';
import { useRestClient, useWpConfig } from '@components/providers/WpConfigProvider';
import { getSeo } from '@utils/seo';
import { rankMathSeoQuery } from '@queries';

/** SEO metadata of a post: Yoast SEO's data when present, else title/excerpt/image. */
export const useSeo = (post: WpPost | null | undefined): WpSeo | undefined =>
  useMemo(() => getSeo(post), [post]);

/**
 * SEO metadata from Rank Math's headless endpoint for a page URL on the WordPress site
 * (enable "Headless CMS Support" in Rank Math → General Settings → Others).
 */
export const useRankMathSeo = (url: string | undefined | null) => {
  const { restUrl } = useWpConfig();
  const client = useRestClient();
  return useQuery<WpSeo, Error>({
    ...rankMathSeoQuery(client, url ?? ''),
    enabled: !!url && !!restUrl,
  });
};
