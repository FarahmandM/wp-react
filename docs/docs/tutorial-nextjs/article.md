---
title: '3. Articles and comments (Next.js)'
description: 'Next.js tutorial chapter 3: static article pages with safe Gutenberg blocks, SEO metadata, real 404 pages and comments.'
---

# 3. Articles and comments

![An article in Morning Paper](/img/tutorial/article.webp)

## Safe HTML on the server

The content of an article is HTML. Before wp-react puts it on a page, it removes everything dangerous, such as scripts.
That needs a DOM, which browsers have and Node.js does not. Without one, wp-react plays safe on the server and shows the
HTML as plain text.

So you give the server a DOM: the package `jsdom`, which you installed in chapter 1. Next.js runs `instrumentation.ts` once
when the server starts:

```ts
// instrumentation.ts
export async function register() {
  if (process.env.NEXT_RUNTIME === 'nodejs') await import('./lib/dom');
}
```

```ts
// lib/dom.ts
import { AsyncLocalStorage } from 'node:async_hooks';
import { JSDOM } from 'jsdom';

declare global {
  var serverWindow: JSDOM['window'] | undefined;
}

const { window } = new JSDOM('');

// jsdom reads the clock when it parses HTML, which Next.js does not allow while it builds a page.
// The time does not end up in the page, so parse outside of the page that is being built.
const outside = AsyncLocalStorage.snapshot();
const { parseFromString } = window.DOMParser.prototype;
window.DOMParser.prototype.parseFromString = function (...args) {
  return outside(() => parseFromString.apply(this, args));
};

globalThis.serverWindow = window;
```

This file hands the DOM to wp-react. In the browser there is no `serverWindow`, and wp-react uses the browser's own DOM.

```ts
// lib/sanitizer.ts
import { configureSanitizer } from 'wp-react';

if (globalThis.serverWindow) configureSanitizer({ window: globalThis.serverWindow });
```

## The article

`<WpBlocks>` renders the content block by block. For the blocks you name in `components`, it uses your component: here,
quotes become large pull quotes. All other blocks are shown as safe HTML.

Links inside articles point to WordPress. The click handler opens them on your site instead.

```tsx
// components/ArticleBody.tsx
'use client';

import { useRouter } from 'next/navigation';
import type { MouseEvent } from 'react';
import { WpBlocks, type WpBlockComponentProps, type WpPostType } from 'wp-react';
import '@/lib/sanitizer';
import { toPath } from '@/lib/site';

const PullQuote = ({ children }: WpBlockComponentProps) => (
  <figure className="pull-quote">
    <blockquote>{children}</blockquote>
  </figure>
);

export function ArticleBody({ post }: { post: Pick<WpPostType, 'content' | 'blocks'> }) {
  const router = useRouter();

  const openWordPressLinks = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a');
    const newTab = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey;
    const path = link && toPath(link.href);
    if (!path || newTab) return;
    event.preventDefault();
    router.push(path);
  };

  return (
    <div onClick={openWordPressLinks}>
      <WpBlocks post={post} className="prose" components={{ 'core/quote': PullQuote }} />
    </div>
  );
}
```

::: tip Add the blocks to the REST API
WordPress sends the content as one piece of HTML, without the block structure. Your article looks fine, but `PullQuote` is
not used yet. Add the [snippet from Gutenberg blocks](/docs/blocks#where-the-blocks-come-from) to WordPress, and every
quote uses your component.
:::

Everything around the content is a server component:

```tsx
// components/Article.tsx
import Link from 'next/link';
import { WpImage } from 'wp-react';
import { formatDate, type WpPost } from 'wp-react/server';
import { categoryOf, text } from '@/lib/site';
import { ArticleBody } from './ArticleBody';

export function Article({ post }: { post: WpPost }) {
  const image = post._embedded?.['wp:featuredmedia']?.[0];
  const category = categoryOf(post);
  const minutes = Math.ceil(text(post.content.rendered).split(/\s+/).length / 220);

  return (
    <article className="article">
      <header>
        {category && (
          <Link href={`/category/${category.slug}`} className="label">
            {text(category.name)}
          </Link>
        )}
        <h1>{text(post.title.rendered)}</h1>
        {post.type === 'post' && (
          <p className="muted">
            {post._embedded?.author?.[0]?.name} · {formatDate(post.date, 'en-US')} · {minutes} min
            read
          </p>
        )}
      </header>
      {image?.source_url && (
        <WpImage
          image={image}
          className="cover"
          sizes="(max-width: 44rem) 100vw, 42rem"
          caption={false}
          priority
        />
      )}
      <ArticleBody post={{ content: post.content, blocks: post.blocks }} />
    </article>
  );
}
```

## Comments

Comments change often and need the login, so they are loaded in the browser. WordPress accepts comments through its API only
from logged-in users; visitors get a link to the login, which you add in chapter 5.

Comments are HTML written by strangers. Never use `dangerouslySetInnerHTML` without `sanitizeHtml`.

```tsx
// components/Comments.tsx
'use client';

import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { formatDate, sanitizeHtml, useAuth, useComments, useCreateComment } from 'wp-react';
import { text } from '@/lib/site';

export function Comments({ postId }: { postId: number }) {
  const { comments, isLoading } = useComments(postId, { order: 'asc', per_page: 50 });
  if (isLoading) return null;

  return (
    <section className="comments">
      <h2>{comments.length === 1 ? '1 comment' : `${comments.length} comments`}</h2>
      {comments.map((comment) => (
        <div key={comment.id} className="comment">
          <strong>{text(comment.author_name)}</strong>{' '}
          <span className="muted">{formatDate(comment.date, 'en-US')}</span>
          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(comment.content.rendered) }} />
        </div>
      ))}
      <CommentForm postId={postId} />
    </section>
  );
}

function CommentForm({ postId }: { postId: number }) {
  const { isAuthenticated } = useAuth();
  const create = useCreateComment();
  const [content, setContent] = useState('');

  if (!isAuthenticated) {
    return (
      <p>
        <Link href="/desk" className="label">
          Log in to comment
        </Link>
      </p>
    );
  }

  const send = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ post: postId, content }, { onSuccess: () => setContent('') });
  };

  return (
    <form className="stack" onSubmit={send} style={{ marginTop: '1.5rem' }}>
      <label>
        Your comment
        <textarea rows={4} required value={content} onChange={(e) => setContent(e.target.value)} />
      </label>
      <button disabled={create.isPending}>Post comment</button>
      {create.error && <p className="error">{text(create.error.message)}</p>}
      {create.data?.status === 'hold' && (
        <p className="muted">Thank you. Your comment appears after we have checked it.</p>
      )}
    </form>
  );
}
```

## The page

```tsx
// app/[slug]/page.tsx
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { getSeo, toNextMetadata } from 'wp-react/server';
import { Article } from '@/components/Article';
import { Comments } from '@/components/Comments';
import { getEntry, getPosts } from '@/lib/wp';

export const ensureStatic = 'navigation';
export const instant = false;

export async function generateStaticParams() {
  const { posts } = await getPosts();
  return posts.map((post) => ({ slug: decodeURIComponent(post.slug) }));
}

export async function generateMetadata({ params }: PageProps<'/[slug]'>): Promise<Metadata> {
  const { slug } = await params;
  const metadata = toNextMetadata(getSeo(await getEntry(slug))) as Metadata;
  return {
    ...metadata,
    alternates: { canonical: `/${slug}` },
    openGraph: { ...metadata.openGraph, url: `/${slug}` },
  };
}

export default async function ArticlePage({ params }: PageProps<'/[slug]'>) {
  const { slug } = await params;
  const entry = await getEntry(slug);
  if (!entry) notFound();
  return (
    <>
      <Article post={entry} />
      {entry.comment_status === 'open' && (
        <Suspense>
          <Comments postId={entry.id} />
        </Suspense>
      )}
    </>
  );
}
```

A lot happens in this file:

- **`generateStaticParams`** names the newest articles, which are built in advance. All others are built when the first
  visitor opens them, and then kept.
- **`ensureStatic = 'navigation'`** tells Next.js to finish a page before sending it. This way, an article that does not
  exist gets a real "404 Not Found", which search engines understand.
  `instant = false` is its counterpart for clicks inside the site: wait for the article instead of showing a placeholder.
- **`generateMetadata`** fills in the title, description and image for search engines and social networks. If you use
  Yoast SEO, `getSeo` takes them from there. The address is that of your site, because the article lives here.
- **`<Suspense>`** is needed around components that load data in the browser with hooks.
- `getEntry` looks for a post first and then for a page, because both have the same kind of address in WordPress. It is
  called twice, but thanks to `'use cache'` WordPress is asked only once.

**More about this:** [Gutenberg blocks](/docs/blocks) · [SEO](/docs/advanced#seo)

Next: [search and categories](/docs/tutorial-nextjs/search).
