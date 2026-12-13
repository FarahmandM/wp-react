import type { WpPost } from '@models/post';
import type { WpSeo, WpSeoImage, YoastHeadJson } from '@models/seo';
import { toPlainText, truncate } from './formatters';
import { safeUrl } from './sanitize';

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  ndash: '\u2013',
  mdash: '\u2014',
  hellip: '\u2026',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  laquo: '\u00ab',
  raquo: '\u00bb',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
};

const fromCodePoint = (code: number): string | undefined =>
  Number.isInteger(code) && code > 0 && code <= 0x10ffff && (code < 0xd800 || code > 0xdfff)
    ? String.fromCodePoint(code)
    : undefined;

/**
 * Decodes HTML entities (`&amp;`, `&#8217;`, `&#x2019;` \u2026) into plain text, e.g. for titles
 * WordPress returns as HTML. The result is text: render it as text, never as HTML.
 */
export const decodeEntities = (text: string): string => {
  let out = '';
  let i = 0;
  while (i < text.length) {
    const amp = text.indexOf('&', i);
    if (amp === -1) {
      out += text.slice(i);
      break;
    }
    out += text.slice(i, amp);
    const semi = text.indexOf(';', amp + 1);
    if (semi === -1 || semi - amp > 12) {
      out += '&';
      i = amp + 1;
      continue;
    }
    const name = text.slice(amp + 1, semi);
    let decoded: string | undefined;
    if (name[0] === '#') {
      const hex = name[1] === 'x' || name[1] === 'X';
      const digits = name.slice(hex ? 2 : 1);
      if (digits && /^[0-9a-f]+$/i.test(digits) && (hex || /^\d+$/.test(digits))) {
        decoded = fromCodePoint(parseInt(digits, hex ? 16 : 10));
      }
    } else {
      decoded = NAMED_ENTITIES[name];
    }
    if (decoded === undefined) {
      out += '&';
      i = amp + 1;
    } else {
      out += decoded;
      i = semi + 1;
    }
  }
  return out;
};

/** HTML \u2192 plain text with entities decoded and whitespace collapsed. */
const htmlToText = (html: string | undefined): string | undefined => {
  if (!html) return undefined;
  const text = decodeEntities(toPlainText(html)).split(/\s+/).join(' ').trim();
  return text || undefined;
};

const parseRobots = (value: string | undefined) => {
  const tokens = (value ?? '')
    .toLowerCase()
    .split(',')
    .map((t) => t.trim());
  return {
    index: !tokens.includes('noindex') && !tokens.includes('none'),
    follow: !tokens.includes('nofollow') && !tokens.includes('none'),
  };
};

const toNumber = (value: unknown): number | undefined => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : undefined;
};

const cleanImages = (images: WpSeoImage[]): WpSeoImage[] =>
  images.flatMap((image) => {
    const url = safeUrl(image.url);
    return url ? [{ ...image, url }] : [];
  });

const emptySeo = (source: WpSeo['source']): WpSeo => ({
  robots: { index: true, follow: true },
  openGraph: { images: [] },
  twitter: {},
  jsonLd: [],
  source,
});

const fromYoast = (y: YoastHeadJson): WpSeo => {
  const seo = emptySeo('yoast');
  seo.title = y.title;
  seo.description = y.description;
  seo.canonical = safeUrl(y.canonical);
  seo.robots = parseRobots(
    [y.robots?.index, y.robots?.follow].filter((v): v is string => !!v).join(',')
  );
  seo.openGraph = {
    title: y.og_title,
    description: y.og_description,
    url: safeUrl(y.og_url),
    type: y.og_type,
    siteName: y.og_site_name,
    locale: y.og_locale,
    images: cleanImages(
      (Array.isArray(y.og_image) ? y.og_image : []).map((img) => ({
        url: img.url,
        width: toNumber(img.width),
        height: toNumber(img.height),
        type: img.type,
        alt: img.alt,
      }))
    ),
    publishedTime: y.article_published_time,
    modifiedTime: y.article_modified_time,
  };
  seo.twitter = {
    card: y.twitter_card,
    title: y.twitter_title,
    description: y.twitter_description,
    image: safeUrl(y.twitter_image),
    site: y.twitter_site,
  };
  if (y.schema && typeof y.schema === 'object') seo.jsonLd = [y.schema];
  return seo;
};

const fromPost = (post: WpPost): WpSeo => {
  const seo = emptySeo('fallback');
  const title = htmlToText(post.title?.rendered);
  const excerpt = htmlToText(post.excerpt?.rendered);
  const description = excerpt ? truncate(excerpt, 160) : undefined;
  const media = post._embedded?.['wp:featuredmedia']?.[0];
  seo.title = title;
  seo.description = description;
  seo.canonical = safeUrl(post.link);
  seo.openGraph = {
    title,
    description,
    url: seo.canonical,
    type: post.type === 'post' ? 'article' : 'website',
    images: media?.source_url ? cleanImages([{ url: media.source_url, alt: media.alt_text }]) : [],
    publishedTime: post.date_gmt ? `${post.date_gmt}Z` : undefined,
    modifiedTime: post.modified_gmt ? `${post.modified_gmt}Z` : undefined,
  };
  seo.twitter = { card: media?.source_url ? 'summary_large_image' : 'summary', title, description };
  return seo;
};

/**
 * SEO metadata of a post or page: from Yoast SEO's `yoast_head_json` when present, otherwise
 * built from the title, excerpt and featured image. For Rank Math, use `fetchRankMathSeo`
 * or `useRankMathSeo`, which read Rank Math's headless endpoint.
 */
export const getSeo = (post: WpPost | null | undefined): WpSeo | undefined => {
  if (!post) return undefined;
  return post.yoast_head_json ? fromYoast(post.yoast_head_json) : fromPost(post);
};

/* -------------------------------------------------------------------------- */
/* Rank Math: parse the <head> HTML returned by /rankmath/v1/getHead          */
/* -------------------------------------------------------------------------- */

const isSpace = (ch: string | undefined) =>
  ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === '\f';

/**
 * Reads the attributes of a tag starting after its name, in one pass.
 * Returns the attributes and the index just past the closing `>`.
 */
const readAttributes = (html: string, start: number) => {
  const attrs: Record<string, string> = {};
  let i = start;
  while (i < html.length) {
    while (isSpace(html[i]) || html[i] === '/') i++;
    if (i >= html.length) break;
    if (html[i] === '>') return { attrs, end: i + 1 };
    let name = '';
    while (i < html.length && !isSpace(html[i]) && !'=>/'.includes(html[i])) name += html[i++];
    while (isSpace(html[i])) i++;
    let value = '';
    if (html[i] === '=') {
      i++;
      while (isSpace(html[i])) i++;
      const quote = html[i];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, i + 1);
        const stop = close === -1 ? html.length : close;
        value = html.slice(i + 1, stop);
        i = stop + 1;
      } else {
        while (i < html.length && !isSpace(html[i]) && html[i] !== '>') value += html[i++];
      }
    }
    if (name) attrs[name.toLowerCase()] = decodeEntities(value);
  }
  return { attrs, end: html.length };
};

const readTagName = (html: string, start: number) => {
  let i = start;
  let name = '';
  while (i < html.length && /[a-z0-9]/i.test(html[i])) name += html[i++];
  return { name: name.toLowerCase(), end: i };
};

/** Index of `</tag` (case-insensitive) at or after `from`, or -1. */
const indexOfClose = (lower: string, tag: string, from: number) => lower.indexOf(`</${tag}`, from);

/**
 * Parses SEO tags (`<title>`, `<meta>`, `<link rel="canonical">`, JSON-LD scripts) from
 * head HTML, such as what Rank Math's `getHead` endpoint returns. Nothing is rendered as
 * HTML: the result holds only text and checked URLs.
 */
export const parseHeadHtml = (html: string): WpSeo => {
  const seo = emptySeo('rankmath');
  const meta: Record<string, string> = {};
  const images: WpSeoImage[] = [];
  const lower = html.toLowerCase();
  let i = 0;

  while (i < html.length) {
    const lt = html.indexOf('<', i);
    if (lt === -1) break;
    const { name, end: nameEnd } = readTagName(html, lt + 1);
    if (!name) {
      i = lt + 1;
      continue;
    }
    const { attrs, end } = readAttributes(html, nameEnd);
    i = end;

    if (name === 'title') {
      const close = indexOfClose(lower, 'title', end);
      if (close === -1) break;
      seo.title = decodeEntities(html.slice(end, close)).trim() || undefined;
      i = close;
    } else if (name === 'script') {
      const close = indexOfClose(lower, 'script', end);
      if (close === -1) break;
      if ((attrs.type ?? '').toLowerCase() === 'application/ld+json') {
        try {
          const data = JSON.parse(html.slice(end, close));
          if (data && typeof data === 'object') seo.jsonLd.push(data);
        } catch {
          // Ignore malformed JSON-LD.
        }
      }
      i = close;
    } else if (name === 'link' && (attrs.rel ?? '').toLowerCase() === 'canonical') {
      seo.canonical = safeUrl(attrs.href);
    } else if (name === 'meta') {
      const key = (attrs.property ?? attrs.name ?? '').toLowerCase();
      const content = attrs.content;
      if (!key || content === undefined) continue;
      if (key === 'og:image') images.push({ url: content });
      else if (key === 'og:image:width' && images.length)
        images[images.length - 1].width = toNumber(content);
      else if (key === 'og:image:height' && images.length)
        images[images.length - 1].height = toNumber(content);
      else if (key === 'og:image:alt' && images.length) images[images.length - 1].alt = content;
      else if (key === 'og:image:type' && images.length) images[images.length - 1].type = content;
      else if (!(key in meta)) meta[key] = content;
    }
  }

  seo.description = meta.description;
  seo.robots = parseRobots(meta.robots);
  seo.openGraph = {
    title: meta['og:title'],
    description: meta['og:description'],
    url: safeUrl(meta['og:url']),
    type: meta['og:type'],
    siteName: meta['og:site_name'],
    locale: meta['og:locale'],
    images: cleanImages(images),
    publishedTime: meta['article:published_time'],
    modifiedTime: meta['article:modified_time'],
  };
  seo.twitter = {
    card: meta['twitter:card'],
    title: meta['twitter:title'],
    description: meta['twitter:description'],
    image: safeUrl(meta['twitter:image']),
    site: meta['twitter:site'],
  };
  return seo;
};

/** A subset of Next.js's `Metadata` type, so this package does not depend on Next.js. */
export interface NextMetadataLike {
  title?: string;
  description?: string;
  alternates?: { canonical?: string };
  robots?: { index: boolean; follow: boolean };
  openGraph?: {
    title?: string;
    description?: string;
    url?: string;
    siteName?: string;
    locale?: string;
    type?: string;
    images?: Array<{ url: string; width?: number; height?: number; alt?: string }>;
    publishedTime?: string;
    modifiedTime?: string;
  };
  twitter?: {
    card?: string;
    title?: string;
    description?: string;
    images?: string[];
    site?: string;
  };
}

const compact = <T extends object>(obj: T): T =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined)) as T;

/**
 * Converts SEO data to the shape of Next.js `generateMetadata()`:
 * `return toNextMetadata(getSeo(post)) as Metadata`.
 */
export const toNextMetadata = (seo: WpSeo | null | undefined): NextMetadataLike => {
  if (!seo) return {};
  const og = seo.openGraph;
  return compact({
    title: seo.title,
    description: seo.description,
    alternates: seo.canonical ? { canonical: seo.canonical } : undefined,
    robots: seo.robots,
    openGraph: compact({
      title: og.title,
      description: og.description,
      url: og.url,
      siteName: og.siteName,
      locale: og.locale,
      type: og.type,
      images: og.images.length
        ? og.images.map(({ url, width, height, alt }) => compact({ url, width, height, alt }))
        : undefined,
      publishedTime: og.publishedTime,
      modifiedTime: og.modifiedTime,
    }),
    twitter: compact({
      card: seo.twitter.card,
      title: seo.twitter.title,
      description: seo.twitter.description,
      images: seo.twitter.image ? [seo.twitter.image] : undefined,
      site: seo.twitter.site,
    }),
  });
};

/**
 * Serializes JSON-LD for a `<script type="application/ld+json">`. `<`, `>` and `&` are
 * escaped, so data from WordPress can never close the script tag.
 */
export const serializeJsonLd = (data: unknown): string =>
  JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .split(String.fromCharCode(0x2028))
    .join('\\u2028')
    .split(String.fromCharCode(0x2029))
    .join('\\u2029');
