---
title: Draft previews
description: 'Open the WordPress Preview button in your React site: drafts and unpublished changes, without a login.'
---

# Draft previews

On a headless site, the **Preview** button in WordPress opens the WordPress theme, not your React site. With this setup
it opens your site and shows the draft, or the unsaved changes of a published post:

1. A PHP snippet makes the Preview button open your site, with a signed link that works for one hour.
2. A page in your site shows the post with `usePreview()`.

Editors do not have to log in to your React site.

## 1. The WordPress snippet

Add this to your theme's `functions.php` or the Code Snippets plugin, and set the address of your preview page in the
first line:

```php
define('WP_REACT_PREVIEW_URL', 'https://example.com/preview');

/** Signs "this user may preview this post until this time". */
function wp_react_preview_signature($post_id, $user_id, $expires) {
    return hash_hmac('sha256', "wp-react-preview|$post_id|$user_id|$expires", wp_salt('auth'));
}

/** Sends the editor to the preview page, with a new link that works for one hour. */
function wp_react_open_preview($post_id) {
    $post = get_post($post_id);
    if (!$post || !current_user_can('edit_post', $post->ID)) {
        wp_die('You cannot preview this post.', '', ['response' => 403]);
    }
    $user_id = get_current_user_id();
    $expires = time() + HOUR_IN_SECONDS;
    $token   = "$user_id.$expires." . wp_react_preview_signature($post->ID, $user_id, $expires);
    nocache_headers();
    wp_redirect(add_query_arg(['id' => $post->ID, 'token' => $token], WP_REACT_PREVIEW_URL));
    exit;
}

/** The address behind the Preview button. It makes a new link on every click. */
function wp_react_preview_button_url($post_id) {
    return admin_url("admin-post.php?action=wp_react_preview&post=$post_id");
}
add_action('admin_post_wp_react_preview', function () {
    wp_react_open_preview((int) ($_GET['post'] ?? 0));
});
add_action('admin_post_nopriv_wp_react_preview', 'auth_redirect'); // log in first

add_filter('preview_post_link', function ($link, $post) {
    $type = get_post_type_object($post->post_type);
    return $type && $type->show_in_rest ? wp_react_preview_button_url($post->ID) : $link;
}, 10, 2);

// For drafts, the block editor does not use the filter above but the post's own link.
add_action('rest_api_init', function () {
    foreach (get_post_types(['show_in_rest' => true]) as $type) {
        add_filter("rest_prepare_$type", function ($response, $post, $request) {
            if ($request['context'] === 'edit' && in_array($post->post_status, ['auto-draft', 'draft', 'pending'], true)) {
                $response->data['link'] = wp_react_preview_button_url($post->ID);
            }
            return $response;
        }, 10, 3);
    }
});

// Any other preview that would open in the WordPress theme.
add_action('template_redirect', function () {
    if (is_preview() && current_user_can('edit_post', get_queried_object_id())) {
        wp_react_open_preview(get_queried_object_id());
    }
}, 1); // before WordPress redirects to the permalink

add_action('rest_api_init', function () {
    // GET /wp-json/wp-react/v1/preview/<id>?token=…
    register_rest_route('wp-react/v1', '/preview/(?P<id>\d+)', [
        'methods'             => 'GET',
        'args'                => ['token' => ['type' => 'string', 'required' => true]],
        'permission_callback' => function ($request) {
            $id      = (int) $request['id'];
            $invalid = new WP_Error('wp_react_preview_invalid', 'Invalid preview link.', ['status' => 403]);
            $token   = $request['token'];
            if (!is_string($token) || !preg_match('/^(\d+)\.(\d+)\.([a-f0-9]{64})$/', $token, $parts)) {
                return $invalid;
            }
            list(, $user_id, $expires, $signature) = $parts;
            if (!hash_equals(wp_react_preview_signature($id, $user_id, $expires), $signature)) {
                return $invalid;
            }
            if (time() > (int) $expires) {
                return new WP_Error('wp_react_preview_expired', 'This preview link has expired.', ['status' => 403]);
            }
            // The user may have lost access since the link was made.
            if (!get_post($id) || get_post_status($id) === 'trash' || !user_can((int) $user_id, 'edit_post', $id)) {
                return $invalid;
            }
            wp_set_current_user((int) $user_id); // to read the author, terms and image of a draft
            return true;
        },
        'callback'            => function ($request) {
            $post       = clone get_post((int) $request['id']);
            $type       = get_post_type_object($post->post_type);
            $controller = $type && $type->show_in_rest ? $type->get_rest_controller() : null;
            if (!$controller instanceof WP_REST_Posts_Controller) {
                return new WP_Error('wp_react_preview_invalid', 'Invalid preview link.', ['status' => 403]);
            }

            // Changes that are not published yet are kept in an autosave.
            $autosave = wp_get_post_autosave($post->ID);
            if ($autosave && $autosave->post_modified_gmt >= $post->post_modified_gmt) {
                $post->post_title   = $autosave->post_title;
                $post->post_content = $autosave->post_content;
                $post->post_excerpt = $autosave->post_excerpt;
            }
            $post->post_password = ''; // the editor may see it

            // Let get_post() return the preview too, e.g. for a `blocks` field. In this request only:
            // a non-persistent group is not written to Redis or Memcached.
            wp_cache_add_non_persistent_groups('posts');
            wp_cache_set($post->ID, $post, 'posts');

            $request->set_param('context', 'view');
            return $controller->prepare_item_for_response($post, $request);
        },
    ]);
});
```

::: warning Use at your own risk
This code is an example, provided as-is under the [MIT License](https://github.com/FarahmandM/wp-react/blob/master/LICENSE), without warranty.
Review it and test it on a staging site before using it in production; you are responsible for the code you run on
your site.
:::

## 2. The preview page

Make a page at the address you set above (`/preview`):

```tsx
import { usePreview, WpPost } from 'wp-react';

function PreviewPage() {
  const { post, isLoading, isInvalid, isExpired, error } = usePreview(window.location.search);

  if (isLoading) return <p>Loading preview…</p>;
  if (post) return <WpPost post={post} />;
  if (isExpired) return <p>This preview link has expired. Click Preview in WordPress again.</p>;
  if (isInvalid) return <NotFound />;
  return <p>The preview could not be loaded: {error?.message}</p>;
}
```

`post` has the same shape as a post from `usePostBySlug()`, so render it with the components of your normal page. For
other post types, look at `post.type` (`post`, `page`, `product`, …) to choose the template.

The preview is loaded again when the editor comes back to the tab, so after **Save draft** they only have to switch
tabs. For unsaved changes, they click Preview again.

`usePreview()` accepts a query string, `URLSearchParams` (React Router's `useSearchParams()[0]`, Next.js's
`useSearchParams()`) or an object with `id` and `token`.

## Next.js and other servers

```tsx
// app/preview/page.tsx
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { fetchPreview, getPreviewParams } from 'wp-react/server';

export const metadata = { robots: { index: false } };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default function PreviewPage(props: Props) {
  return (
    <Suspense fallback={<p>Loading the preview…</p>}>
      <Preview {...props} />
    </Suspense>
  );
}

// Reading `searchParams` makes Next.js run this for every request, so a preview is never cached.
async function Preview({ searchParams }: Props) {
  const params = getPreviewParams(await searchParams);
  if (!params) notFound();
  const post = await fetchPreview(
    new QueryClient(),
    { restUrl: process.env.WP_REST_URL! },
    params
  ).catch(() => null);
  if (!post)
    return <p>This preview link is invalid or has expired. Click Preview in WordPress again.</p>;
  return <Article post={post} />; // your own component
}
```

## Good to know

- **Who can open a link:** anyone who has it, for one hour, and only for that one post. Only users who can edit the post
  can make one, and it stops working if they lose that access. To change the time, edit `HOUR_IN_SECONDS`.
- wp-react does not send the visitor's own login with a preview request.
- **What it shows:** the title, content and excerpt as in the editor, also in the `blocks` field from
  [Gutenberg blocks](/docs/blocks). For a published post, other changes that are not saved yet (featured image,
  categories, custom fields) show up only after saving.
- With cached Next.js pages, see also [Instant updates](/docs/instant-updates).
- Exclude `/preview` from search engines and from any page cache or CDN.
