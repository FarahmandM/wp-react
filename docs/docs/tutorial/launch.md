---
title: '6. Previews and going live'
description: 'Tutorial chapter 6: make the WordPress Preview button open your site, publish the app, and find out what else wp-react can do.'
---

# 6. Previews and going live

## The Preview button

Authors who write in WordPress click **Preview** to see their draft. Let it open your site. The page is short, because
`Article` from chapter 3 does the work:

```tsx
// src/PreviewPage.tsx
import { usePreview } from 'wp-react';
import { Article } from './Article';

export function PreviewPage() {
  const { post, isLoading, isExpired, isInvalid, error } = usePreview(window.location.search);

  if (isLoading) return <p className="notice">Loading the preview…</p>;
  if (post) return <Article post={post} />;
  if (isExpired) return <p className="notice">This link has expired. Click Preview again.</p>;
  if (isInvalid) return <p className="notice">This page does not exist.</p>;
  return <p className="notice">The preview could not be loaded: {error?.message}</p>;
}
```

```tsx
// src/App.tsx
import { Route, Routes } from 'react-router';
import { ArticlePage } from './ArticlePage';
import { CategoryPage } from './CategoryPage';
import { DeskPage } from './DeskPage';
import { Layout } from './Layout';
import { PostList } from './PostList';
import { PreviewPage } from './PreviewPage';
import { SearchPage } from './SearchPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<PostList lead />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="desk" element={<DeskPage />} />
        <Route path="preview" element={<PreviewPage />} />
        <Route path="category/:slug" element={<CategoryPage />} />
        <Route path=":slug" element={<ArticlePage />} />
        <Route path="*" element={<p className="notice">This page does not exist.</p>} />
      </Route>
    </Routes>
  );
}
```

In WordPress, add the snippet from [Draft previews](/docs/previews#_1-the-wordpress-snippet) and set its address to
`http://localhost:5173/preview` while you try it. Later, change it to your real address.

## Go live

```bash
npm run build
```

The folder `dist` now holds your finished site. Upload it to any host for static sites. Two settings matter:

- **`VITE_WP_URL`** has to be set where the build runs, if your host builds the site for you.
- **Send every address to `index.html`.** Otherwise a reload of `/hello-world` shows "Not found", because that file does
  not exist. Hosts call this "single-page app" or "rewrite" mode.

WordPress should use `https`, because logins are sent to it. Its own theme is still public; the canonical links from
chapter 3 tell search engines that your React site is the original.

::: tip Search engines and link previews
This app builds its pages in the browser. Google can read them, but many social networks do not run JavaScript, so a
shared link shows no picture. If that matters to you, render on the server: the same data functions work in Next.js,
Remix and Astro, see [Server-side rendering](/docs/advanced#server-side-rendering).
:::

Before you announce the site, go through the [security checklist](/docs/security).

## What else you can do

You have used most of wp-react. The rest, when you need it:

| You want to                                                    | Use                                                            |
| -------------------------------------------------------------- | -------------------------------------------------------------- |
| show products, events or other custom content                  | [`useCollection`, `useItemBySlug`, `useTerms`](/docs/advanced) |
| load exactly the fields you need with WPGraphQL                | [`useGraphQLQuery`](/docs/hooks/use-graphql-query)             |
| render on the server with Next.js, Remix or Astro              | [`wp-react/server`](/docs/advanced#server-side-rendering)      |
| refresh cached Next.js pages the moment a post changes         | [Instant updates](/docs/instant-updates)                       |
| keep users logged in after a reload, and log out on the server | [`withCredentials` and `logoutUrl`](/docs/hooks/use-auth)      |
| replace more blocks with your own components                   | [Gutenberg blocks](/docs/blocks)                               |
| use the SEO data of Yoast SEO or Rank Math                     | [SEO](/docs/advanced#seo)                                      |
| call an endpoint of a plugin                                   | [`useApiClient`](/docs/hooks/use-api-client)                   |
| check your WordPress addresses and login from the terminal     | [the CLI](/docs/cli)                                           |

Did you build something with wp-react, or is a step unclear? Tell us in the
[issues on GitHub](https://github.com/FarahmandM/wp-react/issues).
