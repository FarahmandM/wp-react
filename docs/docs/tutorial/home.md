---
title: '2. The home page'
description: 'Tutorial chapter 2: a header with the WordPress menu, a lead story, responsive images and a Load more button.'
---

# 2. The home page

The home page shows the newest article large, the others as cards, and loads more on request. The header with the menu
is the same on every page.

## The header

`<WpMenu>` loads the menu you made in WordPress. With `nested`, submenus become dropdowns.

Its links point to WordPress, for example `https://YOUR-SITE/about/`. Because your app uses the same paths, the click
handler in `Layout` opens them inside the app instead. This works for links inside articles too.

```tsx
// src/Layout.tsx
import type { MouseEvent } from 'react';
import { Link, Outlet, useNavigate } from 'react-router';
import { formatDate, WpMenu } from 'wp-react';
import { toPath } from './lib';

const today = formatDate(new Date().toISOString());

export function Layout() {
  const navigate = useNavigate();

  const openWordPressLinks = (event: MouseEvent) => {
    const link = (event.target as Element).closest('a');
    const newTab = event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey;
    const path = link && toPath(link.href);
    if (!path || newTab) return;
    event.preventDefault();
    navigate(path);
  };

  return (
    <div onClick={openWordPressLinks}>
      <header className="masthead wrap">
        <Link to="/" className="brand">
          Morning Paper
        </Link>
        <p className="muted">{today}</p>
        <div className="bar">
          <WpMenu location="primary" nested errorFallback={<span />} />
          <nav className="tools" aria-label="Tools">
            <Link to="/search">Search</Link>
            <Link to="/desk">Desk</Link>
          </nav>
        </div>
      </header>
      <main className="wrap">
        <Outlet />
      </main>
    </div>
  );
}
```

## Cards

wp-react asks WordPress to include the featured image and the categories with each post, in `_embedded`. `Cover` shows
the image. `<WpImage>` gives the browser all sizes WordPress has made, so a phone does not download the large one; `sizes`
says how wide the image is shown.

```tsx
// src/PostCard.tsx
import { Link } from 'react-router';
import { formatDate, truncate, WpImage, type WpPostType } from 'wp-react';
import { categoryOf, text } from './lib';

interface CoverProps {
  post: WpPostType;
  sizes: string;
  priority?: boolean;
}

export function Cover({ post, sizes, priority }: CoverProps) {
  const image = post._embedded?.['wp:featuredmedia']?.[0];
  if (!image?.source_url) return <div className="cover-empty" />;
  return (
    <WpImage image={image} className="cover" sizes={sizes} priority={priority} caption={false} />
  );
}

export function PostCard({ post, lead = false }: { post: WpPostType; lead?: boolean }) {
  const category = categoryOf(post);
  return (
    <article className={lead ? 'lead' : 'card'}>
      <Link to={`/${post.slug}`} tabIndex={-1} aria-hidden="true">
        <Cover
          post={post}
          priority={lead}
          sizes={lead ? '(max-width: 48rem) 100vw, 40rem' : '(max-width: 40rem) 100vw, 22rem'}
        />
      </Link>
      <div>
        <h2>
          <Link to={`/${post.slug}`}>{text(post.title.rendered)}</Link>
        </h2>
        <p>{truncate(text(post.excerpt.rendered), lead ? 220 : 110)}</p>
        <p className="muted">
          {category && (
            <>
              <Link to={`/category/${category.slug}`} className="label">
                {text(category.name)}
              </Link>{' '}
              ·{' '}
            </>
          )}
          {formatDate(post.date)}
        </p>
      </div>
    </article>
  );
}
```

## The list

`useInfinitePosts` loads one page after the other and keeps them all in `posts`. The list takes `params`, so the category
pages in chapter 4 can use it again.

```tsx
// src/PostList.tsx
import { useInfinitePosts } from 'wp-react';
import { PostCard } from './PostCard';

export function PostList({ params, lead }: { params?: Record<string, unknown>; lead?: boolean }) {
  const { posts, isLoading, error, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useInfinitePosts({ per_page: 7, ...params });

  if (isLoading) return <p className="notice">Loading articles…</p>;
  if (error) return <p className="notice">The articles could not be loaded: {error.message}</p>;
  if (!posts.length) return <p className="notice">Nothing here yet.</p>;

  const cards = lead ? posts.slice(1) : posts;
  return (
    <>
      {lead && <PostCard post={posts[0]} lead />}
      <div className="grid">
        {cards.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}
      </div>
      {hasNextPage && (
        <p className="center">
          <button className="quiet" onClick={fetchNextPage} disabled={isFetchingNextPage}>
            {isFetchingNextPage ? 'Loading…' : 'Load more articles'}
          </button>
        </p>
      )}
    </>
  );
}
```

## Put it together

```tsx
// src/App.tsx
import { Route, Routes } from 'react-router';
import { Layout } from './Layout';
import { PostList } from './PostList';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<PostList lead />} />
        <Route path="*" element={<p className="notice">This page does not exist.</p>} />
      </Route>
    </Routes>
  );
}
```

Your home page is ready. Go to an article and back: the list appears at once, because it is still in the cache.

**More about this:** [Menus](/docs/menus) · [Responsive images](/docs/images) · [usePosts](/docs/hooks/use-posts)

Next: [articles](/docs/tutorial/article).
