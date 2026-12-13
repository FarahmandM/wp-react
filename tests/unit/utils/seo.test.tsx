import React from 'react';
import { render, renderHook, waitFor } from '@testing-library/react';
import { mockHttp } from '../../http';
import { createWrapper } from '../../testUtils';
import { decodeEntities, getSeo, parseHeadHtml, serializeJsonLd, toNextMetadata } from '@utils/seo';
import { WpSeo } from '@components/WpSeo';
import { useRankMathSeo, useSeo } from '@hooks/useSeo';
import type { WpPost } from '@models/post';

const post = (extra: Partial<WpPost> = {}): WpPost =>
  ({
    id: 1,
    date: '2026-01-02T03:04:05',
    date_gmt: '2026-01-02T03:04:05',
    modified: '2026-01-03T03:04:05',
    modified_gmt: '2026-01-03T03:04:05',
    title: { rendered: 'Tom &amp; Jerry&#8217;s <em>day</em>' },
    content: { rendered: '' },
    excerpt: { rendered: '<p>An   excerpt\n with &hellip; text</p>' },
    slug: 'tom',
    status: 'publish',
    type: 'post',
    link: 'https://site.test/tom/',
    ...extra,
  }) as WpPost;

test('decodeEntities handles named, decimal and hex entities and leaves junk alone', () => {
  expect(decodeEntities('a &amp; b &#8217; &#x2019; &hellip;')).toBe('a & b \u2019 \u2019 \u2026');
  expect(decodeEntities('&bogus; & &#xZZ; &#0; &#55296; &amp')).toBe(
    '&bogus; & &#xZZ; &#0; &#55296; &amp'
  );
  expect(decodeEntities('&' + 'x'.repeat(20) + ';')).toBe('&' + 'x'.repeat(20) + ';');
});

test('getSeo falls back to the post itself', () => {
  const seo = getSeo(
    post({
      _embedded: {
        'wp:featuredmedia': [{ id: 2, source_url: 'https://site.test/a.jpg', alt_text: 'A' }],
      },
    })
  )!;
  expect(seo.source).toBe('fallback');
  expect(seo.title).toBe('Tom & Jerry\u2019s day');
  expect(seo.description).toBe('An excerpt with \u2026 text');
  expect(seo.canonical).toBe('https://site.test/tom/');
  expect(seo.openGraph).toMatchObject({
    type: 'article',
    images: [{ url: 'https://site.test/a.jpg', alt: 'A' }],
    publishedTime: '2026-01-02T03:04:05Z',
  });
  expect(seo.twitter.card).toBe('summary_large_image');
  expect(getSeo(null)).toBeUndefined();
  expect(getSeo(post({ type: 'page', link: 'javascript:alert(1)' }))!.canonical).toBeUndefined();
});

test('getSeo reads Yoast data and drops unsafe URLs', () => {
  const seo = getSeo(
    post({
      yoast_head_json: {
        title: 'Yoast title',
        description: 'Yoast desc',
        canonical: 'https://site.test/tom/',
        robots: { index: 'noindex', follow: 'follow' },
        og_title: 'OG',
        og_image: [
          { url: 'https://site.test/og.jpg', width: 1200, height: 630 },
          { url: 'javascript:alert(1)' },
        ],
        twitter_card: 'summary',
        twitter_image: 'data:text/html,x',
        schema: { '@context': 'https://schema.org', '@graph': [] },
      },
    })
  )!;
  expect(seo).toMatchObject({
    source: 'yoast',
    title: 'Yoast title',
    robots: { index: false, follow: true },
    openGraph: { title: 'OG', images: [{ url: 'https://site.test/og.jpg', width: 1200 }] },
    twitter: { card: 'summary', image: undefined },
  });
  expect(seo.openGraph.images).toHaveLength(1);
  expect(seo.jsonLd).toHaveLength(1);
});

test('parseHeadHtml reads Rank Math head tags in one pass', () => {
  const head = `
    <!-- Search Engine Optimization by Rank Math -->
    <title>Tom &amp; Jerry</title>
    <meta name="description" content="A &quot;cat&quot; story"/>
    <meta name="robots" content="nofollow, index, max-snippet:-1"/>
    <link rel="canonical" href="https://site.test/tom/" />
    <meta property="og:title" content='OG title' />
    <meta property="og:image" content="https://site.test/1.jpg" />
    <meta property="og:image:width" content="800" />
    <meta property="og:image:height" content="600" />
    <meta property="og:image:alt" content="One" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image" content="javascript:alert(1)" />
    <meta name="twitter:card" content=summary_large_image>
    <meta name=description content="duplicate ignored">
    <meta property="og:url">
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"Article"}</script>
    <script type="application/ld+json">{broken</script>
    <script>alert(1)</script>
    <meta name="unterminated" content="x`;
  const seo = parseHeadHtml(head);
  expect(seo).toMatchObject({
    source: 'rankmath',
    title: 'Tom & Jerry',
    description: 'A "cat" story',
    robots: { index: true, follow: false },
    canonical: 'https://site.test/tom/',
    openGraph: {
      title: 'OG title',
      images: [
        { url: 'https://site.test/1.jpg', width: 800, height: 600, alt: 'One', type: 'image/jpeg' },
      ],
    },
    twitter: { card: 'summary_large_image' },
    jsonLd: [{ '@type': 'Article' }],
  });
  expect(parseHeadHtml('<title>no end').title).toBeUndefined();
  expect(parseHeadHtml('<script type="application/ld+json">{}').jsonLd).toEqual([]);
  expect(parseHeadHtml('< < <meta').title).toBeUndefined();
});

test('parseHeadHtml is linear on hostile input', () => {
  const evil = '<meta a=' + '"'.repeat(1) + ' '.repeat(50000) + '<'.repeat(50000);
  const start = Date.now();
  parseHeadHtml(evil);
  parseHeadHtml('<title>' + '<'.repeat(100000));
  expect(Date.now() - start).toBeLessThan(1000);
});

test('toNextMetadata maps to the Next.js metadata shape', () => {
  expect(toNextMetadata(undefined)).toEqual({});
  const meta = toNextMetadata(
    getSeo(
      post({
        yoast_head_json: {
          title: 'T',
          canonical: 'https://site.test/tom/',
          og_image: [{ url: 'https://site.test/og.jpg' }],
          twitter_image: 'https://site.test/tw.jpg',
        },
      })
    )
  );
  expect(meta).toEqual({
    title: 'T',
    alternates: { canonical: 'https://site.test/tom/' },
    robots: { index: true, follow: true },
    openGraph: { images: [{ url: 'https://site.test/og.jpg' }] },
    twitter: { images: ['https://site.test/tw.jpg'] },
  });
});

test('serializeJsonLd cannot break out of a script tag', () => {
  const out = serializeJsonLd({ name: '</script><script>alert(1)</script> & \u2028' });
  expect(out).not.toMatch(/[<>&\u2028]/);
  expect(JSON.parse(out)).toEqual({ name: '</script><script>alert(1)</script> & \u2028' });
});

test('<WpSeo> renders title, meta, canonical and escaped JSON-LD', () => {
  const { container } = render(
    <WpSeo
      post={post({
        yoast_head_json: {
          title: 'Hello',
          description: 'D',
          robots: { index: 'index', follow: 'nofollow' },
          og_image: [{ url: 'https://site.test/og.jpg', width: 10, height: 5, alt: 'Alt' }],
          canonical: 'https://site.test/tom/',
          schema: { name: '</script><img src=x onerror=alert(1)>' },
        },
      })}
    />
  );
  const html = document.documentElement.innerHTML + container.innerHTML;
  expect(document.title || html).toContain('Hello');
  expect(html).toContain('content="index, nofollow"');
  expect(html).toContain('property="og:image:width" content="10"');
  expect(html).toContain('href="https://site.test/tom/"');
  expect(html).toContain('\\u003c/script\\u003e');
  expect(html).not.toContain('<img');
});

test('<WpSeo> renders nothing without data and can skip JSON-LD', () => {
  const { container } = render(<WpSeo />);
  expect(container.innerHTML).toBe('');
  render(<WpSeo jsonLd={false} seo={{ ...getSeo(post())!, jsonLd: [{ a: 1 }] }} />);
  expect(document.querySelectorAll('script[type="application/ld+json"]')).toHaveLength(0);
});

test('useSeo and useRankMathSeo', async () => {
  const p = post();
  const { result } = renderHook(() => useSeo(p));
  expect(result.current?.title).toBe('Tom & Jerry\u2019s day');

  mockHttp(() => ({ status: 200, data: { success: true, head: '<title>RM</title>' } }));
  const rm = renderHook(() => useRankMathSeo('https://site.test/tom/'), {
    wrapper: createWrapper(),
  });
  await waitFor(() => expect(rm.result.current.data?.title).toBe('RM'));
});
