---
title: '2. The home page (Next.js)'
description: 'Next.js tutorial chapter 2: a server-rendered WordPress menu, a lead story, responsive images and a Load more button.'
---

# 2. The home page

Next.js has two kinds of components, and this chapter uses both:

- **Server components** run on the server only. They load data and send finished HTML. This is the default.
- **Client components** start with `'use client'`. They also run in the browser, so they can react to clicks and use hooks.

The rule for this magazine: reading happens on the server, clicking in the browser.

## The menu

wp-react has a `<WpMenu>` component, but it loads the menu in the browser. Here the menu belongs in the HTML, so
this small server component shows the items from `getMenu()`. A submenu is the same component again.

Menu links point to WordPress, for example `https://YOUR-SITE/about/`. `toPath` turns them into paths of your site, and
`safeUrl` drops links that could run code, such as `javascript:`.

```tsx
// components/Menu.tsx
import Link from 'next/link';
import { safeUrl } from 'wp-react/server';
import { text, toPath } from '@/lib/site';
import type { MenuItem } from '@/lib/wp';

export function Menu({ items, parent = 0 }: { items: MenuItem[]; parent?: number }) {
  const level = items.filter((item) => Number(item.menu_item_parent) === parent);
  if (!level.length) return null;
  return (
    <ul className={parent ? 'sub-menu' : undefined}>
      {level.map((item) => (
        <li key={item.ID}>
          <Link href={toPath(item.url) ?? safeUrl(item.url) ?? '/'}>{text(item.title)}</Link>
          <Menu items={items} parent={item.ID} />
        </li>
      ))}
    </ul>
  );
}
```

## The layout

The hooks of wp-react need three providers: `ReactQueryProvider` stores what was loaded, `WpConfigProvider` knows where
WordPress is, and `WpAuthProvider` knows who is logged in. They are client components, so they get their own file:

```tsx
// components/Providers.tsx
'use client';

import type { ReactNode } from 'react';
import { ReactQueryProvider, WpAuthProvider, WpConfigProvider } from 'wp-react';
import { wpConfig } from '@/lib/site';

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ReactQueryProvider>
      <WpConfigProvider config={wpConfig}>
        <WpAuthProvider>{children}</WpAuthProvider>
      </WpConfigProvider>
    </ReactQueryProvider>
  );
}
```

The layout is around every page:

```tsx
// app/layout.tsx
import type { Metadata } from 'next';
import Link from 'next/link';
import { Menu } from '@/components/Menu';
import { Providers } from '@/components/Providers';
import { SITE_URL } from '@/lib/site';
import { getMenu } from '@/lib/wp';
import './globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Morning Paper',
  description: 'Stories from the city, fresh every morning.',
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  const menu = await getMenu('primary');
  return (
    <html lang="en">
      <body>
        <header className="masthead wrap">
          <Link href="/" className="brand">
            Morning Paper
          </Link>
          <p className="muted">Stories from the city, fresh every morning</p>
          <div className="bar">
            <nav aria-label="Main">
              <Menu items={menu} />
            </nav>
            <nav className="tools" aria-label="Tools">
              <Link href="/search">Search</Link>
              <Link href="/desk">Desk</Link>
            </nav>
          </div>
        </header>
        <main className="wrap">
          <Providers>{children}</Providers>
        </main>
      </body>
    </html>
  );
}
```

## Cards

wp-react asks WordPress to include the featured image and the categories with each post, in `_embedded`. `<WpImage>` gives
the browser all sizes WordPress has made, so a phone does not download the large one.

```tsx
// components/PostCard.tsx
import Link from 'next/link';
import { WpImage } from 'wp-react';
import { formatDate, truncate, type WpPost } from 'wp-react/server';
import { categoryOf, text } from '@/lib/site';

export function PostCard({ post, lead = false }: { post: WpPost; lead?: boolean }) {
  const image = post._embedded?.['wp:featuredmedia']?.[0];
  const category = categoryOf(post);
  return (
    <article className={lead ? 'lead' : 'card'}>
      <Link href={`/${post.slug}`} tabIndex={-1} aria-hidden="true">
        {image?.source_url ? (
          <WpImage
            image={image}
            className="cover"
            priority={lead}
            sizes={lead ? '(max-width: 48rem) 100vw, 40rem' : '(max-width: 40rem) 100vw, 22rem'}
            caption={false}
          />
        ) : (
          <div className="cover-empty" />
        )}
      </Link>
      <div>
        <h2>
          <Link href={`/${post.slug}`}>{text(post.title.rendered)}</Link>
        </h2>
        <p>{truncate(text(post.excerpt.rendered), lead ? 220 : 110)}</p>
        <p className="muted">
          {category && (
            <>
              <Link href={`/category/${category.slug}`} className="label">
                {text(category.name)}
              </Link>{' '}
              ·{' '}
            </>
          )}
          {formatDate(post.date, 'en-US')}
        </p>
      </div>
    </article>
  );
}
```

Note where the imports come from: components from `wp-react`, functions such as `formatDate` from `wp-react/server`.
Server components cannot call functions from `wp-react`, because that part belongs to the browser.

`formatDate` gets a fixed language here. Otherwise the server and the browser could write the date differently, and React
would complain.

## The list

The first articles come from the server. For the rest, `LoadMore` uses the hook `usePosts` in the browser:

```tsx
// components/LoadMore.tsx
'use client';

import { useState } from 'react';
import { usePosts } from 'wp-react';
import { PostCard } from './PostCard';

type Props = { params: { per_page: number; categories?: number }; totalPages: number };

export function LoadMore({ params, totalPages }: Props) {
  const [page, setPage] = useState(1);
  return (
    <>
      {Array.from({ length: page - 1 }, (_, i) => (
        <MorePosts key={i} params={{ ...params, page: i + 2 }} />
      ))}
      {page < totalPages && (
        <p className="center">
          <button className="quiet" onClick={() => setPage(page + 1)}>
            Load more articles
          </button>
        </p>
      )}
    </>
  );
}

function MorePosts({ params }: { params: Record<string, number> }) {
  const { posts, isLoading, error } = usePosts(params);
  if (isLoading) return <p className="notice">Loading articles…</p>;
  if (error) return <p className="notice">The articles could not be loaded: {error.message}</p>;
  return (
    <div className="grid">
      {posts.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
    </div>
  );
}
```

```tsx
// components/PostList.tsx
import { getPosts, PER_PAGE } from '@/lib/wp';
import { LoadMore } from './LoadMore';
import { PostCard } from './PostCard';

export async function PostList({ category, lead }: { category?: number; lead?: boolean }) {
  const params = category ? { categories: category } : {};
  const { posts, totalPages = 1 } = await getPosts(params);
  if (!posts.length) return <p className="notice">Nothing here yet.</p>;
  return (
    <>
      {lead && <PostCard post={posts[0]} lead />}
      <div className="grid">
        {posts.slice(lead ? 1 : 0).map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
      <LoadMore params={{ per_page: PER_PAGE, ...params }} totalPages={totalPages} />
    </>
  );
}
```

## Put it together

```tsx
// app/page.tsx
import { PostList } from '@/components/PostList';

export default function HomePage() {
  return <PostList lead />;
}
```

```tsx
// app/not-found.tsx
export default function NotFound() {
  return <p className="notice">This page does not exist.</p>;
}
```

Your home page is ready. Turn off JavaScript in your browser and reload: everything except "Load more" still works.

**More about this:** [Menus](/docs/menus) · [Responsive images](/docs/images) ·
[Server-side rendering](/docs/advanced#server-side-rendering)

Next: [articles](/docs/tutorial-nextjs/article).
