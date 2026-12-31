---
title: 'Tutorial: build a magazine'
description: 'Build a complete headless WordPress site with React and wp-react, from an empty folder to a finished online magazine.'
---

# Tutorial: build a magazine

In this tutorial you build **Morning Paper**, an online magazine. The articles live in WordPress; the site is a React app
that you write from an empty folder.

![The finished Morning Paper home page](/img/tutorial/home.webp)

It has:

- a home page with a lead story, cards and "Load more" ([chapter 2](/docs/tutorial/home))
- articles with Gutenberg blocks, SEO tags and comments ([chapter 3](/docs/tutorial/article))
- search and category pages ([chapter 4](/docs/tutorial/search))
- a login and a writing desk with image uploads ([chapter 5](/docs/tutorial/desk))
- the WordPress Preview button, and going live ([chapter 6](/docs/tutorial/launch))

::: info Do you want Next.js?
The [Next.js tutorial](/docs/tutorial-nextjs/) builds the same magazine, rendered on the server. That is better for search
engines and link previews, but has more to learn.
:::

You need to know the basics of React. Every file is shown in full, so you can copy it. When a chapter shows a file again,
replace the old one.

## 1. Prepare WordPress

Use any WordPress site you can log in to as an administrator: a test site at your host, or one on your computer. You need
three things there.

**Permalinks.** In **Settings → Permalinks**, choose **Post name**. Articles then have addresses such as `/hello-world/`,
and your React site will use the same ones.

**A menu endpoint.** Install the plugin _WP-REST-API V2 Menus_, or add the small plugin from [Menus](/docs/menus).
Then create a menu in **Appearance → Menus** and assign it to the location `primary`.

**Some content.** A few posts with a featured image, an excerpt and a category look best.

To check it, open `https://YOUR-SITE/wp-json/wp/v2/posts` in the browser. You should see your posts as JSON.

## 2. Create the app

You need Node.js 22.22 or later. In a terminal:

```bash
npm create vite@latest morning-paper -- --template react-ts
cd morning-paper
npm install wp-react@latest @tanstack/react-query react-router
```

If the first command offers to install and start the app, answer no. Then delete `src/App.css` and `src/assets`, and
change the `<title>` in `index.html` to `Morning Paper`.

Create a file `.env` in the `morning-paper` folder with the address of your WordPress site, without a slash at the end:

```env
VITE_WP_URL=https://YOUR-SITE
```

## 3. Connect to WordPress

`src/lib.ts` holds the settings and three small helpers:

```ts
// src/lib.ts
import { decodeEntities, toPlainText, type WpConfig, type WpPostType } from 'wp-react';

export const WP_URL: string = import.meta.env.VITE_WP_URL;

export const wpConfig: WpConfig = {
  restUrl: `${WP_URL}/wp-json`,
  authUrl: `${WP_URL}/wp-json/jwt-auth/v1/token`, // for the login in chapter 5
};

/** WordPress sends titles as HTML (`Tom &amp; Jerry`). This gives the plain text. */
export const text = (html = '') => decodeEntities(toPlainText(html));

/** The path in this app for a WordPress address, or `null` for files and other sites. */
export const toPath = (url: string): string | null => {
  if (!url.startsWith(`${WP_URL}/`)) return null;
  const { pathname } = new URL(url);
  return /^\/(wp-|.*\.\w+$)/.test(pathname) ? null : pathname.replace(/\/$/, '') || '/';
};

/** The first category of a post. */
export const categoryOf = (post: WpPostType) =>
  post._embedded?.['wp:term']?.flat().find((term) => term.taxonomy === 'category');
```

Three providers go around the app: `ReactQueryProvider` caches what was loaded, `WpConfigProvider` knows where WordPress
is, and `WpAuthProvider` knows who is logged in. `ErrorBoundary` shows a message instead of a blank page if something
breaks.

```tsx
// src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { ErrorBoundary, ReactQueryProvider, WpAuthProvider, WpConfigProvider } from 'wp-react';
import App from './App';
import { wpConfig } from './lib';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary
      fallback={<p className="notice">Something went wrong. Please reload the page.</p>}
    >
      <ReactQueryProvider>
        <WpConfigProvider config={wpConfig}>
          <WpAuthProvider>
            <BrowserRouter>
              <App />
            </BrowserRouter>
          </WpAuthProvider>
        </WpConfigProvider>
      </ReactQueryProvider>
    </ErrorBoundary>
  </StrictMode>
);
```

A first `App` proves that the connection works:

```tsx
// src/App.tsx
import { usePosts } from 'wp-react';
import { text } from './lib';

export default function App() {
  const { posts, isLoading, error } = usePosts({ per_page: 5 });

  if (isLoading) return <p className="notice">Loading…</p>;
  if (error) return <p className="notice">WordPress did not answer: {error.message}</p>;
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

Replace `src/index.css` with this file. It holds the design for the whole tutorial, with a dark mode, so you can
concentrate on React from here on.

::: details src/index.css (copy all of it)

<<< ./magazine.css

:::

## 5. Start it

```bash
npm run dev
```

Open the address it shows (usually `http://localhost:5173`). You see the titles of your five newest posts, straight from
WordPress.

The round button in the corner opens the React Query Devtools, which show what is in the cache. It is not part of the
finished site.

::: tip If you see an error instead
Check `VITE_WP_URL` in `.env`, then restart `npm run dev`: Vite reads the file only when it starts. An `https` address
with an invalid certificate does not work either.
:::

Next: [the home page](/docs/tutorial/home).
