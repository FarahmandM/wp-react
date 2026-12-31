---
title: SSR, SEO, mutations and custom types
description: 'Server-side prefetching, Yoast and Rank Math SEO, mutations, comments, slugs, infinite scroll and custom post types with wp-react.'
---

# SSR, SEO, mutations and custom types

## Fetch by slug

```tsx
import { usePostBySlug, usePageBySlug, useItemBySlug } from 'wp-react';

const { data: post, isNotFound, isLoading } = usePostBySlug(slug);
const { data: page } = usePageBySlug('about');
const { data: product } = useItemBySlug<Product>('product', slug, { namespace: 'wp/v2' });
```

`data` is `null` and `isNotFound` is `true` when no item has this slug. That is not an error, so it is not retried.

## Infinite scroll

```tsx
import { useInfinitePosts } from 'wp-react';

const { posts, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfinitePosts({
  per_page: 10,
});
```

## Custom post types and taxonomies

Any type or taxonomy registered with `show_in_rest`, and plugin endpoints through `namespace`:

```tsx
import { useCollection, useCollectionItem, useTerms } from 'wp-react';

const { items: books, totalPages } = useCollection<Book>('book', { per_page: 20 });
const { data: book } = useCollectionItem<Book>('book', 12);
const { items: genres } = useTerms('genre');
```

Namespaces and rest bases are validated, so a value taken from a URL cannot point the request at another endpoint.

## Mutations and comments

```tsx
import {
  useCreatePost,
  useUpdatePost,
  useDeletePost,
  useComments,
  useCreateComment,
} from 'wp-react';

const createPost = useCreatePost({ postType: 'posts' });
const updatePost = useUpdatePost();
const deletePost = useDeletePost();

createPost.mutate({ title: 'Hello', content: '<p>Hi</p>', status: 'draft' });
updatePost.mutate({ id: 42, title: 'New title' });
deletePost.mutate({ id: 42, force: true });

const { comments } = useComments(postId);
const addComment = useCreateComment();
const comment = await addComment.mutateAsync({ post: postId, content: 'Great post!' });
// comment.status === 'hold' means it waits for moderation
```

`useUpdatePost` changes the cached post at once and rolls it back if the request fails. Lists are refreshed after
every change.

## Server-side rendering

Import server code from `wp-react/server`. It does not import React, so it works in Next.js server components,
`generateMetadata()`, Remix loaders, Astro and scripts. Prefetched data uses the hooks' query keys, so the hooks
render it after hydration without another request.

```tsx
import { QueryClient, dehydrate } from '@tanstack/react-query';
import { prefetchPosts, fetchPostBySlug, getSeo, toNextMetadata } from 'wp-react/server';

const wp = { restUrl: process.env.WP_REST_URL! };
const queryClient = new QueryClient();

await prefetchPosts(queryClient, wp, { per_page: 10 });
const post = await fetchPostBySlug(queryClient, wp, 'hello-world'); // null if not found

const dehydratedState = dehydrate(queryClient); // pass to ReactQueryProvider
const metadata = toNextMetadata(getSeo(post)); // for Next.js generateMetadata()
```

The [Next.js tutorial](/docs/tutorial-nextjs/) builds a complete site this way.

### HTML on the server

`sanitizeHtml`, `<WpPost>` and `<WpBlocks>` need a DOM to clean HTML. Without one, the server shows the HTML as plain
text until the browser takes over. Give the server a DOM with `configureSanitizer`:

```ts
import { JSDOM } from 'jsdom';
import { configureSanitizer } from 'wp-react';

configureSanitizer({ window: new JSDOM('').window });
```

In Next.js this takes [a few more lines](/docs/tutorial-nextjs/article#safe-html-on-the-server), because it may not run
while a page is rendered. There, components that use wp-react's data hooks also need a `<Suspense>` around them if your
app uses Cache Components, the default for new apps.

### Private content

On the server, tokens from token storage are never sent, because the storage would be shared by every request. To
read drafts or private content, use a WordPress Application Password, on the server only:

```ts
const wp = {
  restUrl: process.env.WP_REST_URL!,
  applicationPassword: { username: process.env.WP_USER!, password: process.env.WP_APP_PASSWORD! },
};
```

It is sent over https only (http only for localhost). wp-react refuses it in the browser and in `WpConfigProvider`.

## SEO

```tsx
import { WpSeo, useSeo, useRankMathSeo } from 'wp-react';

<WpSeo post={post} />;
const seo = useSeo(post);
const { data } = useRankMathSeo(post.link);
```

`getSeo` and `useSeo` read Yoast SEO's `yoast_head_json`, or build the data from the title, excerpt and featured
image. `useRankMathSeo` reads Rank Math's headless endpoint (enable "Headless CMS Support" in Rank Math). `WpSeo`
renders the title, meta tags, canonical link and escaped JSON-LD; React 19 moves them into the document head.
