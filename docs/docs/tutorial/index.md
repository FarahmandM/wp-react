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

```css
/* src/index.css */
:root {
  color-scheme: light dark;
  --paper: light-dark(#fbfaf7, #14161a);
  --raised: light-dark(#ffffff, #1c1f25);
  --ink: light-dark(#1b1c1e, #eceae4);
  --muted: light-dark(#62646a, #a2a5ad);
  --line: light-dark(#dedbd2, #30343c);
  --accent: light-dark(#0b6b57, #5cc9ae);
  --on-accent: light-dark(#ffffff, #0e1513);
  --serif: 'Iowan Old Style', 'Palatino Linotype', Palatino, Georgia, serif;
  --sans: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
}

* {
  box-sizing: border-box;
}
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font: 1rem/1.6 var(--sans);
}
a {
  color: inherit;
  text-decoration: none;
}
a:hover {
  color: var(--accent);
}
:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 3px;
}
h1,
h2,
h3 {
  margin: 0;
  font-family: var(--serif);
  font-weight: 600;
  line-height: 1.15;
  text-wrap: balance;
}
figure {
  margin: 0;
}
img {
  display: block;
  max-width: 100%;
  height: auto;
}
.wrap {
  width: min(72rem, 100% - 2.5rem);
  margin-inline: auto;
}
main.wrap {
  padding-block: 2.5rem 5rem;
}
.muted {
  color: var(--muted);
  font-size: 0.875rem;
}
.notice {
  max-width: 34rem;
  margin: 4rem auto;
  padding-inline: 1.25rem;
  color: var(--muted);
  text-align: center;
}

/* Header */
.masthead {
  padding-block: 1.75rem 0;
  text-align: center;
}
.masthead .brand {
  font: 600 clamp(2.25rem, 7vw, 4rem) / 1 var(--serif);
  letter-spacing: -0.02em;
}
.masthead .muted {
  margin: 0.6rem 0 1.25rem;
}
.bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem 1.5rem;
  border-block: 1px solid var(--line);
  padding-block: 0.75rem;
  font-size: 0.9375rem;
}
.bar ul {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem 1.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}
.bar li {
  position: relative;
}
.bar .sub-menu {
  position: absolute;
  z-index: 1;
  display: none;
  min-width: 11rem;
  padding: 0.5rem 1rem;
  background: var(--raised);
  border: 1px solid var(--line);
}
.bar li:hover > .sub-menu,
.bar li:focus-within > .sub-menu {
  display: block;
}
.tools {
  display: flex;
  gap: 1.5rem;
}

/* Lead story and cards */
.lead {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 2.5rem;
  align-items: center;
  padding-bottom: 2.5rem;
  border-bottom: 1px solid var(--line);
}
.lead h2 {
  margin-block: 0.5rem 1rem;
  font-size: clamp(1.9rem, 4vw, 3rem);
}
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr));
  gap: 2.5rem 2rem;
  padding-block: 2.5rem;
}
.card h2 {
  margin-block: 0.75rem 0.4rem;
  font-size: 1.375rem;
}
.card p,
.lead p {
  margin: 0 0 0.5rem;
}
.cover img,
.cover-empty {
  width: 100%;
  aspect-ratio: 3 / 2;
  object-fit: cover;
  background: var(--line);
}
.label {
  color: var(--accent);
  font-size: 0.875rem;
  font-weight: 600;
}
.center {
  text-align: center;
}

/* Article */
.article {
  max-width: 42rem;
  margin-inline: auto;
}
.article header {
  margin-bottom: 2rem;
}
.article h1 {
  margin-block: 0.5rem 0.75rem;
  font-size: clamp(2.1rem, 6vw, 3.25rem);
}
.article .cover {
  margin-bottom: 2rem;
}
.article .cover figcaption {
  color: var(--muted);
  font-size: 0.875rem;
}
.prose {
  font: 1.1875rem/1.7 var(--serif);
}
.prose a {
  color: var(--accent);
  text-decoration: underline;
}
.prose h2,
.prose h3 {
  margin-block: 2rem 0.75rem;
}
.pull-quote {
  margin: 2rem 0;
  padding-block: 1.25rem;
  border-block: 1px solid var(--line);
  color: var(--accent);
  font-size: 1.5rem;
  line-height: 1.4;
}
.pull-quote blockquote,
.pull-quote p {
  margin: 0;
}
.comments {
  max-width: 42rem;
  margin: 4rem auto 0;
  padding-top: 2rem;
  border-top: 1px solid var(--line);
}
.comment {
  padding-block: 1rem;
  border-bottom: 1px solid var(--line);
}
.comment p {
  margin: 0.25rem 0;
}

/* Forms */
form.stack,
.stack {
  display: grid;
  gap: 1rem;
}
label {
  display: grid;
  gap: 0.35rem;
  font-size: 0.9375rem;
  font-weight: 600;
}
input,
textarea {
  width: 100%;
  padding: 0.7rem 0.85rem;
  border: 1px solid var(--line);
  border-radius: 4px;
  background: var(--raised);
  color: inherit;
  font: inherit;
  font-weight: 400;
}
button {
  justify-self: start;
  padding: 0.7rem 1.25rem;
  border: 1px solid var(--accent);
  border-radius: 4px;
  background: var(--accent);
  color: var(--on-accent);
  font: 600 0.9375rem/1.2 var(--sans);
  cursor: pointer;
}
button.quiet {
  background: transparent;
  color: var(--accent);
}
button.link {
  padding: 0;
  border: 0;
  background: none;
  font-weight: 400;
}
button.link.muted {
  color: var(--muted);
}
button.link.label {
  color: var(--accent);
}
button:disabled {
  opacity: 0.5;
  cursor: default;
}
progress {
  width: 100%;
  accent-color: var(--accent);
}
.error {
  color: light-dark(#a32020, #ff9a8f);
}

/* Search results and the desk */
.narrow {
  max-width: 42rem;
  margin-inline: auto;
}
.narrow > h1 {
  margin-bottom: 1.5rem;
  font-size: 2.5rem;
}
.rows {
  margin: 1.5rem 0 3rem;
  padding: 0;
  list-style: none;
}
.rows li {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 1rem;
  padding-block: 0.9rem;
  border-bottom: 1px solid var(--line);
}
.rows a {
  font: 600 1.1875rem/1.3 var(--serif);
}
.rows div {
  display: flex;
  flex: none;
  gap: 1rem;
}

@media (max-width: 48rem) {
  .lead {
    grid-template-columns: 1fr;
    gap: 1.25rem;
  }
}
```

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
