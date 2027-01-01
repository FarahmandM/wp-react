# wp-react

[![npm version](https://img.shields.io/npm/v/wp-react?style=flat-square)](https://www.npmjs.com/package/wp-react)
[![npm downloads](https://img.shields.io/npm/dm/wp-react?style=flat-square)](https://www.npmjs.com/package/wp-react)
[![Bundle Size](https://img.shields.io/bundlephobia/minzip/wp-react?style=flat-square)](https://bundlephobia.com/package/wp-react)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=flat-square)](https://opensource.org/licenses/MIT)

> A modern, type-safe React toolkit for building applications powered by the WordPress REST and GraphQL APIs.

📖 **[Full Documentation → wp-react.js.org](https://wp-react.js.org)**

🗞️ **[Tutorial: build a magazine from scratch](https://wp-react.js.org/docs/tutorial/)** (Vite) · **[the same with Next.js](https://wp-react.js.org/docs/tutorial-nextjs/)**

---

`wp-react` is a hook-driven React integration for WordPress. It handles authentication (JWT/OAuth), data fetching, media, menus, and secure HTML rendering, with deep integration into React Query and optional OpenTelemetry tracing.

---

## ✨ Features

- 🪝 **React Hooks:** Easy-to-use hooks for posts, pages, users, media, categories, and GraphQL.
- 🔐 **Authentication:** Built-in JWT Auth with automatic token refreshing and OAuth support.
- ⚙️ **Configurable:** Flexible REST/GraphQL endpoints via Providers or Environment Variables.
- 📦 **React Query:** Zero-config React Query provider with SSR hydration support.
- 🛡️ **Security:** Secure HTML rendering via DOMPurify to prevent XSS.
- 🧰 **CLI Tool:** Bootstrap your project, test endpoints, and validate authentication from the terminal.
- 🧪 **TypeScript:** Strong, fully exported TypeScript types throughout.

---

## 📦 Installation

```bash
# Using npm:
npm install wp-react@latest

# Using yarn:
yarn add wp-react@latest

# Using pnpm:
pnpm add wp-react@latest
```

---

## 🏗️ Complete Working Example (Zero Guesswork)

Here is exactly how to set up a project from scratch.

### Step 1: Create your `.env` file

Create a `.env` file in the root of your React project. This file is used by the `wp-react-cli` tool to test your connection, and acts as a fallback for your React app.

```env
REACT_APP_WP_REST_URL=https://YOUR_WP_WEBSITE/wp-json
REACT_APP_JWT_AUTH_URL=https://YOUR_WP_WEBSITE/wp-json/jwt-auth/v1/token
```

### Step 2: Wrap your App with Providers

In your main entry file (e.g., `App.tsx`), wrap your application with the providers.
_Note: with Create React App or webpack, the provider reads the `.env` values itself, so no `config` prop is needed. With Vite or Next.js, pass them in `config` (see [which bundlers read `.env`](#which-bundlers-read-env))._

```tsx
import React from 'react';
import { WpConfigProvider, WpAuthProvider, ReactQueryProvider } from 'wp-react';
import { BlogFeed } from './BlogFeed';

const App = () => (
  <ReactQueryProvider>
    {/* loadEnvDefaults is true by default, so it reads your .env file automatically! */}
    <WpConfigProvider>
      <WpAuthProvider>
        <BlogFeed />
      </WpAuthProvider>
    </WpConfigProvider>
  </ReactQueryProvider>
);

export default App;
```

### Step 3: Fetch Data using Hooks

Create a component to fetch and display your WordPress data.

```tsx
// BlogFeed.tsx
import { usePosts, sanitizeHtml } from 'wp-react';

export const BlogFeed = () => {
  const { posts, isLoading, error } = usePosts({ per_page: 5 });

  if (isLoading) return <p>Loading posts...</p>;
  if (error) return <p>Error: {error.message}</p>;

  return (
    <div>
      {posts.map((post) => (
        <article key={post.id}>
          {/* Always sanitize WordPress HTML before rendering it (or use <WpPost />). */}
          <h2 dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.title.rendered) }} />
          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(post.content.rendered) }} />
        </article>
      ))}
    </div>
  );
};
```

---

## 🤔 Configuration: `.env` vs `WpConfigProvider`

You might wonder: _"If I pass the `config` prop directly to `WpConfigProvider`, do I still need a `.env` file?"_

- **For the React App:** No. If you hardcode the URLs in the `config` prop, your React app will work perfectly without a `.env` file.
- **For the CLI Tool:** Yes. The `wp-react-cli` commands (`check`, `login`) rely entirely on the `.env` file to know which URLs to test.
- **How they work together:** If you _do_ have a `.env` file and your bundler provides its `REACT_APP_*` values (see below), `WpConfigProvider` reads them as a fallback. If you pass a `config` prop, it overrides the `.env` values.

**Option A: Zero-Config (Create React App, webpack)**
Rely on the `.env` file. The CLI works out of the box, and your React app reads it automatically.

```tsx
{
  /* Reads .env automatically */
}
<WpConfigProvider>
  <YourApp />
</WpConfigProvider>;
```

**Option B: Hardcoded Config**
Pass the URLs directly. Great for testing, but the CLI tool won't have a `.env` file to read.

```tsx
<WpConfigProvider config={{ restUrl: 'https://YOUR_WP_WEBSITE/wp-json' }}>
  <YourApp />
</WpConfigProvider>
```

---

## 🧰 CLI Tool

The package includes a CLI (`wp-react-cli`) to help you configure and test your WordPress connection. It relies on your `.env` file.

> Use `npx -p wp-react wp-react-cli …` (as shown), not `npx wp-react-cli`: outside a project that has wp-react installed, the short form downloads and runs an **unrelated** npm package that is also named `wp-react-cli`.

```bash
# Bootstrap your .env file with an interactive prompt (remembers your previous answers!)
npx -p wp-react wp-react-cli init

# Test JWT or OAuth login from the terminal
npx -p wp-react wp-react-cli login

# Validate that your REST, GraphQL, and Auth URLs are reachable
npx -p wp-react wp-react-cli check
```

---

## 🧩 Usage Examples

### 🔐 Logging In

```tsx
import { useAuth } from 'wp-react';

const Login = () => {
  const { login, logout, user, error, isAuthenticated } = useAuth();

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    await login({
      username: formData.get('username') as string,
      password: formData.get('password') as string,
    });
  };

  if (isAuthenticated) {
    return (
      <div>
        <p>Welcome, {user?.name}!</p>
        <button onClick={logout}>Logout</button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit}>
      <input type="text" name="username" placeholder="Username" required />
      <input type="password" name="password" placeholder="Password" required />
      <button type="submit">Login</button>
      {error && <p style={{ color: 'red' }}>{error}</p>}
    </form>
  );
};
```

### 🖼️ Displaying Media & Menus

```tsx
import { useMedia, WpMenu, WpImage } from 'wp-react';

const Header = () => (
  <header>
    {/* Fetches and renders a WordPress menu by location */}
    <WpMenu location="primary" className="main-nav" />
  </header>
);

const Gallery = () => {
  const { data: media, isLoading } = useMedia({ per_page: 12 });

  if (isLoading) return <p>Loading gallery...</p>;

  return (
    <div className="grid">
      {media?.map((m) => (
        // srcset, sizes, width and height come from the sizes WordPress generated
        <WpImage
          key={m.id}
          image={m}
          sizes="(max-width: 600px) 100vw, 33vw"
          className="gallery-item"
        />
      ))}
    </div>
  );
};
```

#### Menus need a menu endpoint

WordPress core has no public menu endpoint (`/wp/v2/menu-locations` and `/wp/v2/menu-items` require an
administrator login), so `<WpMenu>` reads `/wp-json/menus/v1/locations/<location>`. Provide it in one of two ways:

1. Install and activate the free **WP-REST-API V2 Menus** plugin, or
2. Use this small plugin, which needs nothing else. Save it as `wp-content/plugins/wp-react-menus/wp-react-menus.php`
   and activate **wp-react menus** in Plugins. It registers menu locations (headless sites often use a theme that has
   none) and the public, read-only route `<WpMenu>` expects. If your theme already has the locations you need, delete
   step 1; to use `functions.php` or a Code Snippets snippet instead, copy only the two `add_action` calls.

```php
<?php
/**
 * Plugin Name: wp-react menus
 * Description: Menu locations and a public, read-only menu endpoint for wp-react's <WpMenu>.
 * Version:     1.0.0
 * Requires PHP: 7.4
 */

defined('ABSPATH') || exit;

// 1. Menu locations. Skip this if your theme already registers the ones you need.
add_action('after_setup_theme', function () {
    register_nav_menus([
        'primary' => 'Primary menu',
        'footer'  => 'Footer menu',
    ]);
});

// 2. The endpoint <WpMenu> reads.
add_action('rest_api_init', function () {
    // GET /wp-json/menus/v1/locations: location keys and their labels.
    register_rest_route('menus/v1', '/locations', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true',
        'callback'            => function () {
            return get_registered_nav_menus();
        },
    ]);

    // GET /wp-json/menus/v1/locations/<location>: the menu assigned to a location.
    register_rest_route('menus/v1', '/locations/(?P<location>[a-zA-Z0-9_-]+)', [
        'methods'             => 'GET',
        'permission_callback' => '__return_true', // menus are public on the site anyway
        'callback'            => function (WP_REST_Request $request) {
            $locations = get_nav_menu_locations();
            $location  = $request['location'];
            if (empty($locations[$location])) {
                return new WP_Error('rest_menu_not_found', 'No menu is assigned to this location.', ['status' => 404]);
            }
            $menu  = wp_get_nav_menu_object($locations[$location]);
            $items = wp_get_nav_menu_items($menu->term_id) ?: [];
            return [
                'term_id' => $menu->term_id,
                'name'    => $menu->name,
                'slug'    => $menu->slug,
                'items'   => array_map(fn ($item) => [
                    'ID'               => $item->ID,
                    'title'            => wp_strip_all_tags($item->title),
                    'url'              => $item->url,
                    'menu_item_parent' => (int) $item->menu_item_parent,
                    'menu_order'       => $item->menu_order,
                    'target'           => $item->target,
                ], $items),
            ];
        },
    ]);
});
```

> **Use at your own risk:** this code is an example, provided as-is under the [MIT License](LICENSE), without
> warranty. Review it and test it on a staging site before using it in production; you are responsible for the code
> you run on your site.

Then:

- **Find your location key:** open `/wp-json/menus/v1/locations` (either option lists them) or your theme's
  `register_nav_menus()` call. Common keys are `primary` and `menu-1`.
- **Assign a menu to it:** Appearance → Menus → Manage Locations. Block themes (Twenty Twenty-Three and later) have no
  locations of their own, but once the plugin above registers them, the Menus screen appears there too.

Add `nested` to show submenus as nested lists: `<WpMenu location="primary" nested />`. See the
[menus guide](https://wp-react.js.org/docs/menus) for the markup and a CSS dropdown.

If the menu cannot be loaded, visitors see a short message (or your `errorFallback`), and the cause and fix are logged
to the browser console. For example, `rest_no_route` means the endpoint above is missing.

```tsx
<WpMenu
  location="primary"
  loadingFallback={<NavSkeleton />}
  errorFallback={(info) => (info.reason === 'not-found' ? null : <p>Menu unavailable</p>)}
/>
```

### 🔍 Search

`useSearch` searches posts, pages and custom post types (or terms) with `/wp/v2/search`. It waits until the user stops
typing (300 ms), skips terms shorter than 2 characters, and keeps the previous results while the next ones load.

```tsx
import { useState } from 'react';
import { useSearch } from 'wp-react';

const SearchBox = () => {
  const [input, setInput] = useState('');
  const { results, isFetching, searchedTerm } = useSearch(input, {
    subtype: ['post', 'page'],
    perPage: 8,
  });

  return (
    <div role="search">
      <input type="search" value={input} onChange={(e) => setInput(e.target.value)} />
      {isFetching && <span>Searching…</span>}
      {searchedTerm && !isFetching && !results.length && <p>No results.</p>}
      <ul>
        {results.map((r) => (
          <li key={`${r.type}-${r.id}`}>
            <a href={new URL(r.url).pathname}>{r.title}</a>
          </li>
        ))}
      </ul>
    </div>
  );
};
```

### 🧱 Gutenberg blocks

`<WpBlocks>` renders post content block by block. Give a component for the blocks you want to render in React; every
other block renders as its sanitized HTML. Components work at any depth, also inside groups and columns.

```tsx
import { WpBlocks, type WpBlockComponentProps } from 'wp-react';

const Callout = ({ attrs, children }: WpBlockComponentProps) => (
  <aside className={`callout callout--${attrs.tone ?? 'info'}`}>{children}</aside>
);

<WpBlocks post={post} components={{ 'acme/callout': Callout, 'core/image': MyImage }} />;
```

The public REST API only sends `content.rendered`, without the block structure. Add a `blocks` field with this snippet
(`functions.php` or Code Snippets) so `<WpBlocks post={post}>` gets the blocks, including the HTML of dynamic blocks:

```php
add_action('rest_api_init', function () {
    register_rest_field(['post', 'page'], 'blocks', [
        'get_callback' => function ($data) {
            $post = get_post($data['id']);
            if (!$post || post_password_required($post) || !has_blocks($post->post_content)) {
                return null; // wp-react falls back to content.rendered
            }
            $with_html = function (array $blocks) use (&$with_html) {
                return array_map(function ($block) use ($with_html) {
                    $block['rendered'] = render_block($block);
                    $block['innerBlocks'] = $with_html($block['innerBlocks']);
                    return $block;
                }, $blocks);
            };
            return $with_html(parse_blocks($post->post_content));
        },
        'schema' => ['type' => ['array', 'null'], 'context' => ['view', 'edit']],
    ]);
});
```

> **Use at your own risk:** this code is an example, provided as-is under the [MIT License](LICENSE), without
> warranty. Review it and test it on a staging site before using it in production; you are responsible for the code
> you run on your site.

Without it, `<WpBlocks>` uses `content.raw` (only sent to users who can edit the post, with `context: 'edit'`), else
renders `content.rendered` as one block. `parseBlocks(content)` is exported too. See the
[blocks guide](https://wp-react.js.org/docs/blocks) for details and limitations.

### 👀 Draft previews

Make the WordPress **Preview** button open your React site, with drafts and unpublished changes. Editors do not have to
log in to your site: the button opens a signed link that works for one hour, for that one post.

```tsx
import { usePreview, WpPost } from 'wp-react';

// Your page at /preview
function PreviewPage() {
  const { post, isLoading, isExpired } = usePreview(window.location.search);
  if (isLoading) return <p>Loading preview…</p>;
  if (post) return <WpPost post={post} />;
  return <p>{isExpired ? 'This link has expired. Click Preview again.' : 'Not found'}</p>;
}
```

WordPress needs a code snippet for this: see the [draft previews guide](https://wp-react.js.org/docs/previews), which
also has a Next.js example (`fetchPreview()`).

### 🧬 Any GraphQL query

```tsx
import { useGraphQLQuery, useGraphQLMutation, wpKeys } from 'wp-react';

const QUERY = `query PostBySlug($slug: ID!) { post(id: $slug, idType: SLUG) { title date } }`;

const { data, error } = useGraphQLQuery<{ post: { title: string; date: string } | null }>(QUERY, {
  slug,
});

const createPost = useGraphQLMutation<unknown, { title: string }>(
  `mutation ($title: String!) { createPost(input: { title: $title }) { post { id } } }`,
  { invalidate: [wpKeys.graphql()] }
);
```

Errors are `WpGraphQLError`s with the GraphQL `errors`. On the server, `fetchGraphQLQuery(queryClient, config, query,
variables)` from `wp-react/server` prefetches under the same key.

### 🔗 Routes by slug, "load more", custom post types

```tsx
import { usePostBySlug, useInfinitePosts, useCollection, useTerms } from 'wp-react';

function BlogPost({ slug }: { slug: string }) {
  const { data: post, isNotFound, isLoading } = usePostBySlug(slug);
  if (isLoading) return <p>Loading…</p>;
  if (isNotFound) return <NotFound />;
  return <WpPost post={post!} />;
}

function Blog() {
  const { posts, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfinitePosts({
    per_page: 10,
  });
  return (
    <>
      {posts.map((p) => (
        <WpPost key={p.id} post={p} />
      ))}
      {hasNextPage && (
        <button onClick={fetchNextPage} disabled={isFetchingNextPage}>
          Load more
        </button>
      )}
    </>
  );
}

// Custom post types and taxonomies (registered with show_in_rest), or plugin endpoints:
const { items: books } = useCollection<Book>('book', { per_page: 20 });
const { items: genres } = useTerms('genre');
const { items: products } = useCollection<Product>('products', {}, { namespace: 'wc/store/v1' });
```

### ✍️ Writing data and comments

The mutation hooks need a logged-in user with the right capabilities. Cached lists and posts are refreshed for you.

```tsx
import {
  useCreatePost,
  useUpdatePost,
  useDeletePost,
  useUploadMedia,
  useComments,
  useCreateComment,
} from 'wp-react';

const createPost = useCreatePost(); // or useCreatePost({ postType: 'book' })
createPost.mutate({ title: 'Hello', content: '<p>Hi</p>', status: 'draft' });

const updatePost = useUpdatePost();
updatePost.mutate({ id: 42, title: 'New title' }); // shown at once, rolled back if it fails

const deletePost = useDeletePost();
deletePost.mutate({ id: 42 }); // trash; { id: 42, force: true } deletes permanently

const upload = useUploadMedia(); // upload.progress (percent), upload.cancel()
const media = await upload.mutateAsync({ file, alt: 'A red bicycle' });
updatePost.mutate({ id: 42, featured_media: media.id });

const { comments } = useComments(postId, { order: 'asc' });
const addComment = useCreateComment();
const comment = await addComment.mutateAsync({ post: postId, content: 'Great post!' });
if (comment.status === 'hold') showToast('Your comment is awaiting moderation.');
```

### ⚡ Server-side rendering (Next.js, Remix, Astro)

`wp-react/server` contains the parts that work without React (REST client, prefetch helpers, SEO), so it can be
imported in Next.js server components, `generateMetadata()`, loaders and scripts. The prefetch helpers use the same
query keys as the hooks, so after hydration the hooks render the prefetched data without a second request.

```tsx
// app/blog/[slug]/page.tsx (Next.js App Router)
import { QueryClient, dehydrate } from '@tanstack/react-query';
import { notFound } from 'next/navigation';
import type { Metadata } from 'next';
import { fetchPostBySlug, getSeo, toNextMetadata } from 'wp-react/server';
import { ReactQueryProvider } from 'wp-react';
import { BlogPost } from './BlogPost'; // a client component that calls usePostBySlug(slug)

const wp = { restUrl: process.env.WP_REST_URL! };

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const post = await fetchPostBySlug(new QueryClient(), wp, (await params).slug);
  return toNextMetadata(getSeo(post)) as Metadata;
}

export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const queryClient = new QueryClient();
  const post = await fetchPostBySlug(queryClient, wp, slug);
  if (!post) notFound();
  return (
    <ReactQueryProvider dehydratedState={dehydrate(queryClient)}>
      <BlogPost slug={slug} />
    </ReactQueryProvider>
  );
}
```

Helpers: `prefetchPosts`, `prefetchPost`, `prefetchPages`, `prefetchCategories`, `prefetchInfinitePosts`,
`prefetchCollection`, `prefetchPostBySlug`, `prefetchPageBySlug`, `fetchPostBySlug`, `fetchPageBySlug`,
`fetchItemBySlug`, `fetchRankMathSeo`, plus `createServerClient(config)` and the query keys `wpKeys` (also useful for
`queryClient.invalidateQueries({ queryKey: wpKeys.posts() })`). Each helper takes a config or a `WpRestClient`.

**Instant updates.** Cached Next.js pages can be refreshed as soon as a post changes in WordPress.
`createRevalidateHandler()` checks the signed message WordPress sends and tells you what changed:

```ts
// app/api/revalidate/route.ts
import { revalidatePath } from 'next/cache';
import { createRevalidateHandler } from 'wp-react/server';

export const POST = createRevalidateHandler({
  secret: process.env.WP_REVALIDATE_SECRET,
  onChange: ({ postType, slug }) => {
    if (postType === 'post') revalidatePath(`/blog/${slug}`);
  },
});
```

WordPress needs a code snippet for this: see the [instant updates guide](https://wp-react.js.org/docs/instant-updates).

**Drafts and private content on the server.** Use a WordPress
[Application Password](https://make.wordpress.org/core/2020/11/05/application-passwords-integration-guide/)
(Users → Profile → Application Passwords) on the server only:

```ts
const wp = {
  restUrl: process.env.WP_REST_URL!,
  applicationPassword: { username: process.env.WP_USER!, password: process.env.WP_APP_PASSWORD! },
};
```

It is sent as HTTP Basic auth over https only (http is allowed for `localhost`). wp-react refuses to use it in the browser,
and `WpConfigProvider` throws if it is given one. Keep it out of `NEXT_PUBLIC_*` / `VITE_*` variables. Content fetched
with it is private: do not cache it in a shared or static page.

### 🔎 SEO (Yoast SEO, Rank Math)

```tsx
import { WpSeo, useSeo, useRankMathSeo } from 'wp-react';

<WpSeo post={post} />; // Yoast SEO (yoast_head_json), or title/excerpt/featured image
const seo = useSeo(post); // the same data as an object
const { data } = useRankMathSeo(post.link); // Rank Math: enable "Headless CMS Support" in its settings
<WpSeo seo={data} />;
```

`<WpSeo>` renders `<title>`, `<meta>`, the canonical link and JSON-LD. React 19 moves them into `<head>`; with React 18
render it inside a head manager such as `react-helmet-async`. In the Next.js App Router use `toNextMetadata()` (see
above). Only text and checked URLs are taken from the SEO data (no raw HTML), and JSON-LD is escaped so it cannot close
its `<script>` tag.

---

## 🔌 API Reference

### Providers

| Component            | Props                                                                                   | Description                                                                                                                   |
| -------------------- | --------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `WpConfigProvider`   | `config?: Partial<WpConfig>`, `loadEnvDefaults?: boolean`                               | Sets API endpoints and options, and provides the shared REST client. Reads `.env` automatically if `loadEnvDefaults` is true. |
| `WpAuthProvider`     | `children: ReactNode`                                                                   | Manages JWT authentication state and token refreshing.                                                                        |
| `ReactQueryProvider` | `dehydratedState?: DehydratedState`, `enableDevtools?: boolean`, `client?: QueryClient` | Wraps the app in React Query with SSR hydration support. Devtools are lazy-loaded.                                            |

### Hooks

| Hook                 | Arguments                                                      | Returns                                                                    | Description                                                                                    |
| -------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `usePosts`           | `params?: object`                                              | `{ posts, totalPages, totalItems, isLoading, error, refetch }`             | Fetches posts with pagination headers.                                                         |
| `usePost`            | `id: number`                                                   | `UseQueryResult<WpPost>`                                                   | Fetches a single post by ID.                                                                   |
| `usePages`           | `params?: object`                                              | `UseQueryResult<WpPost[]>`                                                 | Fetches WordPress pages.                                                                       |
| `useCategories`      | `params?: object`                                              | `{ categories, isLoading, error, refetch }`                                | Fetches categories.                                                                            |
| `useUser`            | `id: number`                                                   | `{ user, isLoading, error, refetch }`                                      | Fetches a user by ID.                                                                          |
| `useMedia`           | `params?: object`                                              | `UseQueryResult<WpMedia[]>`                                                | Fetches media library items.                                                                   |
| `useAuth`            | -                                                              | `{ user, login, logout, refreshToken, error, isLoading, isAuthenticated }` | Authentication state and actions. Restores the session on load.                                |
| `useGraphQLPosts`    | -                                                              | `UseQueryResult<WpGraphQLPost[]>`                                          | Fetches posts via WPGraphQL.                                                                   |
| `useGraphQLQuery`    | `query`, `variables?`, `queryOptions?`                         | `UseQueryResult<T>`                                                        | Runs any WPGraphQL query, cached and typed.                                                    |
| `useGraphQLMutation` | `mutation`, `{ invalidate?, ...options }`                      | `UseMutationResult<T>`                                                     | Runs a WPGraphQL mutation and refetches the given query keys.                                  |
| `useSearch`          | `term`, `{ type?, subtype?, perPage?, debounce?, minLength? }` | `{ results, totalItems, isDebouncing, isFetching, searchedTerm, … }`       | Debounced site search with `/wp/v2/search`.                                                    |
| `useApiClient`       | -                                                              | `WpRestClient`                                                             | The shared authenticated REST client (`get`, `getWithMeta`, `post`, `put`, `patch`, `delete`). |
| `usePostBySlug`      | `slug`, `{ params?, ...queryOptions }`                         | `{ data, isNotFound, isLoading, error, refetch }`                          | Fetches a post by slug (e.g. from `/blog/:slug`). `data` is `null` when nothing matches.       |
| `usePageBySlug`      | `slug`, `{ params?, ...queryOptions }`                         | `{ data, isNotFound, isLoading, error, refetch }`                          | Same, for pages.                                                                               |
| `useItemBySlug`      | `restBase`, `slug`, `{ namespace?, params? }`                  | `{ data, isNotFound, isLoading, error, refetch }`                          | Same, for any post type.                                                                       |
| `useInfinitePosts`   | `params?: object`                                              | `{ posts, fetchNextPage, hasNextPage, isFetchingNextPage, totalItems, … }` | "Load more" / infinite scroll over posts.                                                      |
| `useCollection`      | `restBase`, `params?`, `{ namespace? }`                        | `{ items, totalItems, totalPages, isLoading, error, refetch }`             | Lists any custom post type or plugin endpoint, e.g. `useCollection<Book>('book')`.             |
| `useCollectionItem`  | `restBase`, `id`, `{ namespace?, params? }`                    | `UseQueryResult<T>`                                                        | One item of a custom post type.                                                                |
| `useTerms`           | `taxonomy`, `params?`, `{ namespace? }`                        | `{ items, totalItems, totalPages, isLoading, error, refetch }`             | Terms of any taxonomy (`tags`, `genre`, …).                                                    |
| `useComments`        | `postId`, `params?`                                            | `{ comments, totalItems, totalPages, isLoading, error, refetch }`          | Approved comments of a post.                                                                   |
| `useCreateComment`   | -                                                              | `UseMutationResult<WpComment>`                                             | Posts a comment. Check `status`: `hold` means it waits for moderation.                         |
| `useCreatePost`      | `{ postType? }`                                                | `UseMutationResult<WpPost>`                                                | Creates a post (authenticated). Refreshes post lists.                                          |
| `useUpdatePost`      | `{ postType? }`                                                | `UseMutationResult<WpPost>`                                                | Updates a post; the cached post changes at once and rolls back on error.                       |
| `useDeletePost`      | `{ postType? }`                                                | `UseMutationResult`                                                        | Trashes a post, or deletes it with `{ id, force: true }`.                                      |
| `useSeo`             | `post`                                                         | `WpSeoData \| undefined`                                                   | SEO metadata from Yoast SEO, or from the post itself.                                          |
| `useRankMathSeo`     | `url: string`                                                  | `UseQueryResult<WpSeoData>`                                                | SEO metadata from Rank Math's headless endpoint.                                               |
| `usePreview`         | `source` (query string, `URLSearchParams` or object)           | `{ post, isLoading, isInvalid, isExpired, error, refetch }`                | The post of a WordPress preview link, with its unpublished changes.                            |
| `useUploadMedia`     | -                                                              | `UseMutationResult<WpMedia>` plus `{ progress, cancel }`                   | Uploads a file to the media library, with progress.                                            |

### Components

| Component       | Props                                                                     | Description                                                                                                        |
| --------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `WpPost`        | `post: WpPost`, `className?`, `onPostLoaded?`                             | Renders post title and content with DOMPurify sanitization.                                                        |
| `WpMenu`        | `location`, `className?`, `nested?`, `loadingFallback?`, `errorFallback?` | Fetches and renders a menu by theme location; `nested` shows submenus as lists. Needs a menu endpoint (see above). |
| `WpImage`       | `image`, `size?`, `sizes?`, `maxWidth?`, `priority?`, `alt?`, `caption?`  | Responsive image: `srcset`, `width` and `height` from WordPress's image sizes, lazy loading, sanitized caption.    |
| `WpBlocks`      | `post?`, `blocks?` or `content?`, `components?`, `className?`             | Renders Gutenberg content block by block, with your components for chosen blocks.                                  |
| `ErrorBoundary` | `fallback: ReactNode`                                                     | Catches rendering errors in child components.                                                                      |
| `WpSeo`         | `post?` or `seo?`, `jsonLd?`                                              | Renders `<title>`, meta tags, canonical link and JSON-LD.                                                          |

---

## ⚙️ Environment Variables Reference

If you are using the `.env` approach, these are the supported variables:

```env
# Required for REST API
REACT_APP_WP_REST_URL=https://YOUR_WP_WEBSITE.com/wp-json

# Optional for GraphQL
REACT_APP_WP_GRAPHQL_URL=https://YOUR_WP_WEBSITE.com/graphql

# Required for JWT Authentication (Must include the full /token path for the CLI)
REACT_APP_JWT_AUTH_URL=https://YOUR_WP_WEBSITE.com/wp-json/jwt-auth/v1/token
REACT_APP_JWT_REFRESH_URL=https://YOUR_WP_WEBSITE.com/wp-json/jwt-auth/v1/token/refresh

# Optional: Cache TTL in milliseconds (Default: 300000 / 5 mins)
REACT_APP_CACHE_TTL=300000
```

#### Which bundlers read `.env`

`WpConfigProvider` reads `process.env.REACT_APP_WP_REST_URL` and the other variables above. Bundlers replace these
expressions with your `.env` values at build time:

| Bundler                     | Reads `REACT_APP_*` automatically | What to do                                                                                                                        |
| --------------------------- | --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Create React App            | ✅                                | Nothing.                                                                                                                          |
| webpack                     | ✅ with `DefinePlugin`            | Define `process.env.REACT_APP_WP_REST_URL` etc., or the whole `process.env`.                                                      |
| Vite                        | ❌                                | Pass `config={{ restUrl: import.meta.env.VITE_WP_REST_URL }}`, or `define` the `process.env.REACT_APP_*` values in `vite.config`. |
| Next.js (client components) | ❌                                | Only `NEXT_PUBLIC_*` variables reach the browser: `config={{ restUrl: process.env.NEXT_PUBLIC_WP_REST_URL }}`.                    |

The CLI reads `.env` itself, whatever the bundler.

### `WpConfig` options

| Option            | Default                               | Description                                                                                                   |
| ----------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `restUrl`         | env                                   | REST root, e.g. `https://example.com/wp-json` (a trailing `/wp/v2` is accepted).                              |
| `graphqlUrl`      | env                                   | WPGraphQL endpoint.                                                                                           |
| `authUrl`         | `<restUrl>/jwt-auth/v1/token`         | JWT login endpoint.                                                                                           |
| `refreshUrl`      | `<restUrl>/jwt-auth/v1/token/refresh` | JWT refresh endpoint. With `withCredentials`, defaults to `authUrl` (see below).                              |
| `logoutUrl`       | –                                     | Endpoint `logout()` calls so WordPress can revoke the refresh cookie ([snippet](#logging-out-on-the-server)). |
| `tokenStorage`    | `'memory'`                            | `'memory'`, `'session'`, `'local'` or a custom `{ get, set, remove }`.                                        |
| `withCredentials` | `false`                               | Send cookies (HttpOnly refresh-cookie setups).                                                                |
| `trustedOrigins`  | `[]`                                  | Extra origins allowed to receive the access token.                                                            |
| `headers`         | –                                     | Extra headers for every request.                                                                              |
| `defaultParams`   | –                                     | Query params merged into every REST GET (e.g. `{ lang: 'en' }`).                                              |
| `timeout`         | `10000`                               | Request timeout in ms.                                                                                        |
| `cacheTtl`        | `300000`                              | Default React Query stale time.                                                                               |
| `debug`           | `false`                               | Log request method and URL (never headers or bodies).                                                         |

---

## 🔒 Security & Production Setup

Before you go live, go through the [security checklist](https://wp-react.js.org/docs/security).

### Where tokens are stored

By default tokens are kept **in memory only** (`tokenStorage: 'memory'`). An injected script cannot read them back from `localStorage`, but the user is logged out on reload. Pick one of:

| Setup                                     | Config                    | Survives reload | Notes                                                                                                                                                                                                                                                                                                                                   |
| ----------------------------------------- | ------------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **HttpOnly refresh cookie (recommended)** | `withCredentials: true`   | ✅              | WordPress sets the refresh token as an `HttpOnly; Secure; SameSite` cookie (e.g. the _JWT Auth_ plugin by Useful Team). The access token stays in memory and is renewed on load and when it expires, from the token endpoint (`authUrl`). Needs CORS with credentials for your front-end origin (WordPress core's REST CORS allows it). |
| Memory only (default)                     | –                         | ❌              | Safest when you can't use cookies.                                                                                                                                                                                                                                                                                                      |
| `sessionStorage`                          | `tokenStorage: 'session'` | ✅ (same tab)   | Readable by any script on the page.                                                                                                                                                                                                                                                                                                     |
| `localStorage`                            | `tokenStorage: 'local'`   | ✅              | Readable by any script on the page: an XSS bug means a stolen session. Not recommended.                                                                                                                                                                                                                                                 |

```tsx
<WpConfigProvider config={{ restUrl: 'https://cms.example.com/wp-json', withCredentials: true }}>
```

#### Logging out on the server

JavaScript cannot delete the HttpOnly refresh cookie, and the _JWT Auth_ plugin has no logout endpoint. To revoke the
refresh token at logout, add this snippet to your theme's `functions.php` or the Code Snippets plugin:

```php
add_action('rest_api_init', function () {
    // POST /wp-json/wp-react/v1/logout
    register_rest_route('wp-react/v1', '/logout', [
        'methods'             => 'POST',
        'permission_callback' => '__return_true', // the refresh cookie identifies the session
        'callback'            => function () {
            $cookie = isset($_COOKIE['refresh_token']) ? sanitize_text_field(wp_unslash($_COOKIE['refresh_token'])) : '';
            $parts  = explode('.', $cookie); // "<user id>.<token>"
            if (count($parts) === 2 && (int) $parts[0] > 0 && $parts[1] !== '') {
                $user_id = (int) $parts[0];
                $tokens  = get_user_meta($user_id, 'jwt_auth_refresh_tokens', true);
                if (is_array($tokens)) {
                    // Remove only the token this browser holds: other devices stay logged in.
                    $left = array_filter($tokens, fn ($t) => !hash_equals((string) ($t['token'] ?? ''), $parts[1]));
                    if (count($left) < count($tokens)) {
                        update_user_meta($user_id, 'jwt_auth_refresh_tokens', $left);
                    }
                }
            }
            setcookie('refresh_token', '', time() - DAY_IN_SECONDS, COOKIEPATH, COOKIE_DOMAIN, is_ssl(), true);
            return ['success' => true];
        },
    ]);
});
```

> **Use at your own risk:** this code is an example, provided as-is under the [MIT License](LICENSE), without
> warranty. Review it and test it on a staging site before using it in production; you are responsible for the code
> you run on your site.

Then set `logoutUrl`, and `logout()` calls it:

```tsx
<WpConfigProvider
  config={{
    restUrl: 'https://cms.example.com/wp-json',
    withCredentials: true,
    logoutUrl: '/wp-react/v1/logout',
  }}
>
```

An access token that was already issued keeps working until it expires. To install the code as a small plugin instead,
see the [docs](https://wp-react.js.org/docs/hooks/use-auth#logging-out-on-the-server).

### What the library does for you

- The access token is only sent to the origins of `restUrl`, `graphqlUrl`, `authUrl`, `refreshUrl` and `logoutUrl` (plus any `trustedOrigins`). Requests to any other host never get the `Authorization` header, cookies or your configured `headers`.
- On a `401` the token is refreshed **once** (shared between concurrent requests) and the request retried once; if the refresh fails the session is cleared and `useAuth()` reports logged out.
- `logout()`, or a session that ends because the refresh failed, clears the tokens and empties every query, also those on screen, then refetches them as a visitor. Private data is not left behind on screen or in the cache. A refresh, login or request still running when the session ends cannot bring it back or run as the next user. `login()` refetches what was loaded before, with the user's permissions.
- **Logout with a refresh cookie:** JavaScript cannot delete an HttpOnly cookie, and the _JWT Auth_ plugin has no logout endpoint. After `logout()` wp-react stops using the cookie in this browser, also after a reload, until the next login. The cookie itself stays valid on the server until it expires, unless you set `logoutUrl` to [an endpoint that revokes it](#logging-out-on-the-server) (recommended). If the user signs in outside wp-react (single sign-on), call `refreshAuthToken(url, { withCredentials: true, force: true })`.
- GraphQL requests send cookies only to the same origin (WPGraphQL answers other origins with `Access-Control-Allow-Origin: *`, which browsers refuse for requests with cookies). They authenticate with the access token, which is refreshed first if it has expired.
- `sanitizeHtml`, `<WpPost>` and `<WpImage>` strip scripts, event handlers and `javascript:` URLs. `<iframe>` is only kept for allowlisted https hosts (YouTube and Vimeo by default) and is always sandboxed. Configure it with `configureSanitizer({ allowedIframeHosts: [...] })`.
- `<WpMenu>` and `<WpImage>` drop `javascript:`, `data:` and similar URLs (`safeUrl()` is exported too).
- With server-side rendering there is no DOM, so `sanitizeHtml` **escapes** the HTML instead of rendering it. To render sanitized HTML on the server, pass a DOM: `configureSanitizer({ window: new JSDOM('').window })`.

- On the server, tokens from token storage are **never** used (the storage would be shared by every visitor's request). Server code is anonymous unless you pass an `applicationPassword` (server-only, see [Server-side rendering](#-server-side-rendering-nextjs-remix-astro)). To use a token on the server on purpose, pass `useStoredToken: true` to `WpRestClient` / `WpGraphQLClient`.
- REST namespaces and rest bases given to `useCollection`, `useTerms`, `useItemBySlug` and the mutation hooks are validated, so a value from a URL cannot point a request at another endpoint.

### WordPress requirements

- **Menus:** `<WpMenu>` needs the _WP-REST-API V2 Menus_ plugin or the small plugin in [Menus need a menu endpoint](#menus-need-a-menu-endpoint).
- **Login:** a JWT plugin exposing `POST /wp-json/jwt-auth/v1/token`. Tested with WordPress 7.2:

  | Plugin                                            | Login | Refresh / survives reload                         | Authenticated GraphQL          |
  | ------------------------------------------------- | ----- | ------------------------------------------------- | ------------------------------ |
  | _JWT Authentication for WP REST API_ (Tmeister)   | ✅    | ❌ no refresh: users log in again when it expires | ✅                             |
  | _JWT Auth_ (Useful Team), `withCredentials: true` | ✅    | ✅ HttpOnly refresh cookie                        | ❌ the plugin only checks REST |

  Set `JWT_AUTH_SECRET_KEY` in `wp-config.php` for both.

- Serve WordPress over **HTTPS** and restrict CORS to your front-end origin.

### Errors

Every failed request rejects with a `WpApiError` with `status`, `code` (the WordPress error code) and `data`. React Query does not retry 4xx errors (except 408/429).

---

## 🛠 Development & Contributing

Want to contribute? Check out our [Contributing Guidelines](CONTRIBUTING.md) to learn how to set up the project, run tests, and submit a Pull Request.

---

## 📜 License

MIT © 2018-2026 [Farahmand Moslemi](https://github.com/FarahmandM)

The license covers the code samples in this README and in the docs, including the PHP examples. Like the library, they
are provided as-is, without warranty of any kind; see [LICENSE](LICENSE) for the full terms.

---

## Disclaimer

wp-react is an independent open-source project and is not affiliated with, endorsed by, or sponsored by the WordPress Foundation or Meta Platforms, Inc. WordPress® is a registered trademark of the WordPress Foundation. React is a trademark of Meta Platforms, Inc.
