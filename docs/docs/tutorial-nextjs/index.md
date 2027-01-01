---
title: 'Next.js tutorial: build a magazine'
description: 'Build a server-rendered headless WordPress site with Next.js and wp-react, from an empty folder to an online magazine that updates the moment you publish.'
---

# Next.js tutorial: build a magazine

In this tutorial you build **Morning Paper**, an online magazine, with Next.js. The articles live in WordPress; the site
is rendered on the server.

![The finished Morning Paper home page](/img/tutorial/home.webp)

It has:

- a home page with a menu, a lead story and "Load more" ([chapter 2](/docs/tutorial-nextjs/home))
- articles with Gutenberg blocks, SEO tags and comments ([chapter 3](/docs/tutorial-nextjs/article))
- search and category pages ([chapter 4](/docs/tutorial-nextjs/search))
- a login and a writing desk with image uploads ([chapter 5](/docs/tutorial-nextjs/desk))
- updates the moment you publish, and the WordPress Preview button ([chapter 6](/docs/tutorial-nextjs/launch))

::: info Which tutorial is for me?
**This one**, if search engines and link previews matter: visitors get finished pages, which are fast and complete without
JavaScript. You need a host that runs Node.js.

**[The Vite tutorial](/docs/tutorial/)**, if you are new to this or want the simplest hosting. It builds the same magazine
as an app that runs in the browser.
:::

You need to know the basics of React. Every file is shown in full, so you can copy it. When a chapter shows a file again,
replace the old one. The tutorial was tested with Next.js 16.5.

## 1. Prepare WordPress

Use any WordPress site you can log in to as an administrator. You need three things there.

**Permalinks.** In **Settings → Permalinks**, choose **Post name**. Your Next.js site will use the same addresses.

**A menu endpoint.** Install the plugin _WP-REST-API V2 Menus_, or add the small plugin from [Menus](/docs/menus).
Then create a menu in **Appearance → Menus** and assign it to the location `primary`.

**Some content.** At least one published post. A few with a featured image, an excerpt and a category look best.

To check it, open `https://YOUR-SITE/wp-json/wp/v2/posts` in the browser. You should see your posts as JSON.

## 2. Create the app

You need Node.js 22.22 or later. In a terminal:

```bash
npx create-next-app@latest morning-paper --typescript --app --no-tailwind --no-src-dir --use-npm --yes
cd morning-paper
npm install wp-react@latest @tanstack/react-query jsdom
npm install --save-dev @types/jsdom
```

Delete `app/page.module.css`. Then create a file `.env.local` with the addresses of your WordPress site and of this app,
without a slash at the end:

```bash
NEXT_PUBLIC_WP_URL=https://YOUR-SITE
NEXT_PUBLIC_SITE_URL=http://localhost:3000
```

And replace the configuration:

```ts
// next.config.ts
import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  headers: async () => [
    {
      // Other sites cannot put your pages in a frame to trick visitors into clicking something.
      source: '/:path*',
      headers: [
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
      ],
    },
    {
      // Browsers ask the server before they show a page again. Otherwise they may show an old copy once.
      source: '/:path*',
      has: [{ type: 'header', key: 'rsc' }],
      headers: [{ key: 'Cache-Control', value: 'no-cache' }],
    },
  ],
};

export default nextConfig;
```

`cacheComponents` is Next.js's current way of caching, and the default for new apps. You mark what may be cached with
`'use cache'`, as you will see in a moment.

## 3. Connect to WordPress

`lib/site.ts` holds the settings and three small helpers. They work on the server and in the browser.

```ts
// lib/site.ts
import { decodeEntities, toPlainText, type WpConfig, type WpPost } from 'wp-react/server';

export const WP_URL = process.env.NEXT_PUBLIC_WP_URL!;
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL!;

export const wpConfig: WpConfig = {
  restUrl: `${WP_URL}/wp-json`,
  authUrl: `${WP_URL}/wp-json/jwt-auth/v1/token`, // for the login in chapter 5
};

/** WordPress sends titles as HTML (`Tom &amp; Jerry`). This gives the plain text. */
export const text = (html = '') => decodeEntities(toPlainText(html));

/** The path on this site for a WordPress address, or `null` for files and other sites. */
export const toPath = (url: string): string | null => {
  if (!url.startsWith(`${WP_URL}/`)) return null;
  const { pathname } = new URL(url);
  return /^\/(wp-|.*\.\w+$)/.test(pathname) ? null : pathname.replace(/\/$/, '') || '/';
};

/** The first category of a post. */
export const categoryOf = (post: WpPost) =>
  post._embedded?.['wp:term']?.flat().find((term) => term.taxonomy === 'category');
```

`lib/wp.ts` loads the content, on the server only. `wp-react/server` is the part of wp-react that works without React.

```ts
// lib/wp.ts
import { QueryClient } from '@tanstack/react-query';
import { cacheLife, cacheTag } from 'next/cache';
import {
  categoriesQuery,
  createServerClient,
  fetchPageBySlug,
  fetchPostBySlug,
  postsQuery,
} from 'wp-react/server';
import { wpConfig } from './site';

const wp = createServerClient(wpConfig);

export const PER_PAGE = 7;

export async function getPosts(params: { categories?: number } = {}) {
  'use cache';
  cacheLife('days');
  cacheTag('wordpress');
  return new QueryClient().fetchQuery(postsQuery(wp, { per_page: PER_PAGE, ...params }));
}

/** The post with this slug, or else the page, or `null`. */
export async function getEntry(slug: string) {
  'use cache';
  cacheLife('days');
  cacheTag('wordpress');
  const cache = new QueryClient();
  return (await fetchPostBySlug(cache, wp, slug)) ?? (await fetchPageBySlug(cache, wp, slug));
}

export async function getCategories() {
  'use cache';
  cacheLife('days');
  cacheTag('wordpress');
  return new QueryClient().fetchQuery(categoriesQuery(wp, { per_page: 100 }));
}

export interface MenuItem {
  ID: number;
  title: string;
  url: string;
  menu_item_parent: number | string;
}

export async function getMenu(location: string) {
  'use cache';
  cacheLife('hours');
  cacheTag('wordpress');
  const menu = await wp.get<{ items?: MenuItem[] }>(`/menus/v1/locations/${location}`);
  return menu.items ?? [];
}
```

Three lines are in every function:

- `'use cache'` keeps the result, so WordPress is not asked again for every visitor.
- `cacheLife('days')` loads it again after a day.
- `cacheTag('wordpress')` gives it a name. In chapter 6, WordPress uses that name to refresh the pages at once.

A first page proves that the connection works:

```tsx
// app/page.tsx
import { text } from '@/lib/site';
import { getPosts } from '@/lib/wp';

export default async function HomePage() {
  const { posts } = await getPosts();
  return (
    <ul>
      {posts.map((post) => (
        <li key={post.id}>{text(post.title.rendered)}</li>
      ))}
    </ul>
  );
}
```

## 4. The design

Replace `app/globals.css` with this file. It holds the design for the whole tutorial, with a dark mode.

::: details app/globals.css (copy all of it)

<<< ../tutorial/magazine.css

:::

## 5. Start it

```bash
npm run dev
```

Open `http://localhost:3000`. You see the titles of your newest posts. They are already in the HTML: look at the source of
the page.

::: tip If you see an error instead
Check `NEXT_PUBLIC_WP_URL` in `.env.local`, then restart `npm run dev`. If you changed something in WordPress and do not see
it, the old content is still cached: stop the app, delete the folder `.next` and start again. Chapter 6 makes this automatic.
:::

Next: [the home page](/docs/tutorial-nextjs/home).
