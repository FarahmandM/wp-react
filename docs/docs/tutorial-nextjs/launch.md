---
title: '6. Instant updates and going live (Next.js)'
description: 'Next.js tutorial chapter 6: refresh cached pages when you publish in WordPress, show draft previews, and put the site online.'
---

# 6. Instant updates, previews and going live

## Instant updates

When something changes in WordPress, WordPress sends your site a message, and the next visitor gets the new page. Only
WordPress may do that, so the message is signed with a secret. Create one:

```bash
openssl rand -hex 32
```

Add it to `.env.local`. It has no `NEXT_PUBLIC_` in front, so it never reaches the browser:

```bash
WP_REVALIDATE_SECRET=the secret you just created
```

This route checks the signature, then refreshes everything that has the name `wordpress`:

```ts
// app/api/revalidate/route.ts
import { revalidateTag } from 'next/cache';
import { createRevalidateHandler } from 'wp-react/server';

export const POST = createRevalidateHandler({
  secret: process.env.WP_REVALIDATE_SECRET,
  onChange: () => revalidateTag('wordpress', { expire: 0 }),
});
```

In WordPress, add the snippet from [Instant updates](/docs/instant-updates#_2-the-wordpress-snippet) with the same secret
and the address `https://YOUR-NEXT-SITE/api/revalidate`. WordPress must be able to reach that address. With WordPress and
Next.js on your own computer, `http://localhost:3000/api/revalidate` works.

To try it, build and start the real site, and publish an article:

```bash
npm run build
npm start
```

It is on the home page at once. Menus and categories do not send a message: a changed menu shows up within an hour, a new
category within a day.

::: tip Refresh less
One name for everything is simple and never forgets a page. A large site can use more names, for example
``cacheTag(`post-${slug}`)``, and refresh only what changed: `onChange` receives the slug and type of the post.
:::

## The Preview button

Authors who write in WordPress click **Preview** to see their draft. Let it open your site:

```tsx
// app/preview/page.tsx
import { QueryClient } from '@tanstack/react-query';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { fetchPreview, getPreviewParams } from 'wp-react/server';
import { Article } from '@/components/Article';
import { wpConfig } from '@/lib/site';

export const metadata: Metadata = { title: 'Preview', robots: { index: false } };

export default function PreviewPage({ searchParams }: PageProps<'/preview'>) {
  return (
    <Suspense fallback={<p className="notice">Loading the preview…</p>}>
      <Preview searchParams={searchParams} />
    </Suspense>
  );
}

async function Preview({ searchParams }: Pick<PageProps<'/preview'>, 'searchParams'>) {
  const params = getPreviewParams(await searchParams);
  if (!params) notFound();
  const post = await fetchPreview(new QueryClient(), wpConfig, params).catch(() => null);
  if (!post) {
    return <p className="notice">This link is invalid or has expired. Click Preview again.</p>;
  }
  return <Article post={post} />;
}
```

There is no `'use cache'` here, so a preview is never stored. In WordPress, add the snippet from
[Draft previews](/docs/previews#_1-the-wordpress-snippet) and set its address to `http://localhost:3000/preview` while you
try it. Later, change it to your real address.

## Go live

You need a host that runs Node.js apps: a service made for Next.js, or your own server with `npm run build` and
`npm start`. Set these there:

- **`NEXT_PUBLIC_WP_URL`** and **`NEXT_PUBLIC_SITE_URL`**, with your real addresses. They are built into the site, so
  they must be set where the build runs.
- **`WP_REVALIDATE_SECRET`**. Use a new one, not the one from your computer.

Both sites should use `https`. The build loads your articles, so WordPress must be online at that moment. Afterwards,
change the two addresses in the WordPress snippets.

Before you announce the site, go through the [security checklist](/docs/security).

## What else you can do

| You want to                                                    | Use                                                       |
| -------------------------------------------------------------- | --------------------------------------------------------- |
| show products, events or other custom content                  | [`fetchItemBySlug`, `useCollection`](/docs/advanced)      |
| load exactly the fields you need with WPGraphQL                | [`fetchGraphQLQuery`](/docs/hooks/use-graphql-query)      |
| keep users logged in after a reload, and log out on the server | [`withCredentials` and `logoutUrl`](/docs/hooks/use-auth) |
| replace more blocks with your own components                   | [Gutenberg blocks](/docs/blocks)                          |
| call an endpoint of a plugin                                   | [`useApiClient`](/docs/hooks/use-api-client)              |
| check your WordPress addresses and login from the terminal     | [the CLI](/docs/cli)                                      |

Did you build something with wp-react, or is a step unclear? Tell us in the
[issues on GitHub](https://github.com/FarahmandM/wp-react/issues).
