---
title: Instant updates (Next.js)
description: 'Refresh cached Next.js pages as soon as a post is published, changed or removed in WordPress.'
---

# Instant updates (Next.js)

Static pages are fast, but they show old content until they are built again. With this setup WordPress tells your site
when published content changes, and the next visitor gets the new page:

1. A route in your site receives the message and refreshes the pages you choose.
2. A PHP snippet sends the message, signed with a secret that only your two sites know.

## 1. The route in Next.js

Create a long random secret, e.g. with `openssl rand -hex 32`, and store it as `WP_REVALIDATE_SECRET` in the environment
of your Next.js site (not `NEXT_PUBLIC_…`).

```ts
// app/api/revalidate/route.ts
import { revalidatePath } from 'next/cache';
import { createRevalidateHandler } from 'wp-react/server';

export const POST = createRevalidateHandler({
  secret: process.env.WP_REVALIDATE_SECRET,
  onChange: ({ postType, slug, oldSlug }) => {
    if (postType === 'post') {
      revalidatePath('/blog'); // the list
      revalidatePath(`/blog/${slug}`);
      if (oldSlug) revalidatePath(`/blog/${oldSlug}`);
    } else if (postType === 'page') {
      revalidatePath(`/${slug}`);
    }
  },
});
```

`onChange` is called for every change:

| Field      | Description                                                                            |
| ---------- | -------------------------------------------------------------------------------------- |
| `action`   | `publish`, `update`, or `unpublish` (switched to draft, moved to the trash or deleted) |
| `id`       | ID of the post                                                                         |
| `postType` | `post`, `page`, or your custom post type                                               |
| `slug`     | Its slug in readable form (`سلام`, not `%d8%b3…`), as Next.js needs it                 |
| `path`     | Path of the permalink in WordPress, useful if your URLs are the same                   |
| `oldSlug`  | The former slug, only if it changed                                                    |
| `oldPath`  | The former path, only if it changed                                                    |

To refresh everything, call `revalidatePath('/', 'layout')`.

## 2. The WordPress snippet

Add this to your theme's `functions.php` or the Code Snippets plugin, with your own address and the same secret:

```php
define('WP_REACT_REVALIDATE_URL', 'https://example.com/api/revalidate');
define('WP_REACT_REVALIDATE_SECRET', 'the secret from step 1');

/** Notes a change of published content. All changes of a request are sent together at its end. */
function wp_react_content_changed($post, $before, $deleted = false) {
    static $changes = [];

    $was = $before && $before->post_status === 'publish';
    $is  = !$deleted && $post->post_status === 'publish';
    if ((!$was && !$is) || !is_post_type_viewable($post->post_type)) {
        return;
    }
    $path   = fn ($item) => (string) wp_parse_url(get_permalink($item), PHP_URL_PATH);
    $public = $is ? $post : $before; // the trash changes the slug
    $change = [
        'action'   => $is ? ($was ? 'update' : 'publish') : 'unpublish',
        'id'       => $post->ID,
        'postType' => $post->post_type,
        'slug'     => $public->post_name,
        'path'     => $path($public),
    ];
    if ($is && $was && $before->post_name !== $post->post_name) {
        $change['oldSlug'] = $before->post_name;
    }
    if ($is && $was && $path($before) !== $change['path']) {
        $change['oldPath'] = $path($before);
    }

    if (!$changes) {
        add_action('shutdown', function () use (&$changes) {
            wp_react_send_changes(array_values($changes));
        });
    }
    // Saved twice in one request: keep what the first save knew about the old address.
    $first = $changes[$post->ID] ?? [];
    $changes[$post->ID] = array_merge($change, array_intersect_key($first, ['oldSlug' => 1, 'oldPath' => 1]));
}

function wp_react_send_changes($changes) {
    $body     = wp_json_encode(['changes' => $changes]);
    $time     = (string) time();
    $response = wp_remote_post(WP_REACT_REVALIDATE_URL, [
        'timeout' => 5,
        'body'    => $body,
        'headers' => [
            'Content-Type'         => 'application/json',
            'X-WP-React-Timestamp' => $time,
            'X-WP-React-Signature' => hash_hmac('sha256', "$time.$body", WP_REACT_REVALIDATE_SECRET),
        ],
    ]);
    $status = wp_remote_retrieve_response_code($response);
    if ($status !== 200) {
        error_log('wp-react: updating the site failed: ' . (is_wp_error($response) ? $response->get_error_message() : "HTTP $status"));
    }
}

add_action('wp_after_insert_post', function ($id, $post, $update, $before) {
    wp_react_content_changed($post, $before);
}, 10, 4);
add_action('deleted_post', function ($id, $post) {
    wp_react_content_changed($post, $post, true);
}, 10, 2);
```

::: warning Use at your own risk
This code is an example, provided as-is under the [MIT License](https://github.com/FarahmandM/wp-react/blob/master/LICENSE), without warranty.
Review it and test it on a staging site before using it in production; you are responsible for the code you run on
your site.
:::

If you can edit `wp-config.php`, move the two `define` lines there, so the secret is not stored with the theme.

## The page

Give your pages a long cache time. It is a safety net if a message gets lost.

**With Cache Components** (`cacheComponents: true` in `next.config.ts`, the default for new apps), give the cached data a
name and refresh that name:

```tsx
// lib/wp.ts
export async function getPost(slug: string) {
  'use cache';
  cacheLife('days');
  cacheTag('wordpress');
  return fetchPostBySlug(new QueryClient(), wp, slug);
}
```

```ts
// app/api/revalidate/route.ts
export const POST = createRevalidateHandler({
  secret: process.env.WP_REVALIDATE_SECRET,
  onChange: () => revalidateTag('wordpress', { expire: 0 }),
});
```

The [Next.js tutorial](/docs/tutorial-nextjs/) shows a complete site that works like this.

**Without Cache Components**, use the route from step 1 and set the time in the page:

```tsx
// app/blog/[slug]/page.tsx
export const revalidate = 86400; // one day
export const generateStaticParams = async () => []; // build each page on its first visit
```

## Good to know

- **What is sent:** changes to published posts, pages and public custom post types, also from scheduled posts, Quick Edit
  and bulk edits. Drafts are not sent. Changes to menus, categories and comments are not either; the cache time covers
  them.
- **Security:** the route refuses messages without a valid signature or older than five minutes, and every message if no
  secret is set. The clocks of both servers have to be about right.
- **An old page shows up once after a click:** if you host Next.js yourself, the browser may use its own copy first. The
  `headers` rule in the [tutorial's configuration](/docs/tutorial-nextjs/#_2-create-the-app) prevents that.
- **If it does not work:** WordPress writes failures to the PHP error log, e.g. `HTTP 401` when the secrets differ.
  `next dev` does not cache pages; test with `next build` and `next start`.
- **Other frameworks:** the handler takes a standard `Request` and returns a `Response`, so it also works in Remix or
  Astro routes. Clear your own cache in `onChange`.
