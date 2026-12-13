import React from 'react';
import type { WpPost } from '@models/post';
import type { WpSeo as WpSeoData } from '@models/seo';
import { getSeo, serializeJsonLd } from '@utils/seo';

export interface WpSeoProps {
  /** Normalized SEO data (from `getSeo`, `useSeo` or `useRankMathSeo`). */
  seo?: WpSeoData;
  /** Or a post to read SEO data from. */
  post?: WpPost | null;
  /** Output JSON-LD structured data. Default true. */
  jsonLd?: boolean;
}

/**
 * Renders `<title>`, meta tags, the canonical link and JSON-LD. With React 19 these are
 * hoisted into `<head>`; with React 18 render it inside a head manager (e.g. react-helmet-async).
 * In the Next.js App Router use `toNextMetadata()` in `generateMetadata()` instead.
 */
export const WpSeo: React.FC<WpSeoProps> = ({ seo, post, jsonLd = true }) => {
  const data = seo ?? getSeo(post);
  if (!data) return null;

  const og = data.openGraph;
  const tags: Array<[kind: 'name' | 'property', key: string, value: string | undefined]> = [
    ['name', 'description', data.description],
    [
      'name',
      'robots',
      `${data.robots.index ? 'index' : 'noindex'}, ${data.robots.follow ? 'follow' : 'nofollow'}`,
    ],
    ['property', 'og:title', og.title],
    ['property', 'og:description', og.description],
    ['property', 'og:url', og.url],
    ['property', 'og:type', og.type],
    ['property', 'og:site_name', og.siteName],
    ['property', 'og:locale', og.locale],
    ['property', 'article:published_time', og.publishedTime],
    ['property', 'article:modified_time', og.modifiedTime],
    ['name', 'twitter:card', data.twitter.card],
    ['name', 'twitter:title', data.twitter.title],
    ['name', 'twitter:description', data.twitter.description],
    ['name', 'twitter:image', data.twitter.image],
    ['name', 'twitter:site', data.twitter.site],
  ];

  return (
    <>
      {data.title && <title>{data.title}</title>}
      {tags.map(([kind, key, value]) =>
        value ? <meta key={key} {...{ [kind]: key }} content={value} /> : null
      )}
      {og.images.map((image, i) => (
        <React.Fragment key={`og-image-${i}`}>
          <meta property="og:image" content={image.url} />
          {image.width !== undefined && (
            <meta property="og:image:width" content={String(image.width)} />
          )}
          {image.height !== undefined && (
            <meta property="og:image:height" content={String(image.height)} />
          )}
          {image.alt && <meta property="og:image:alt" content={image.alt} />}
        </React.Fragment>
      ))}
      {data.canonical && <link rel="canonical" href={data.canonical} />}
      {jsonLd &&
        data.jsonLd.map((item, i) => (
          <script
            key={`ld-${i}`}
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: serializeJsonLd(item) }}
          />
        ))}
    </>
  );
};
