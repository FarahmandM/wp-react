---
title: Menus
description: 'Render WordPress menus with WpMenu: the menu endpoint it needs, finding location keys, and handling errors.'
---

# Menus

`<WpMenu>` fetches a menu by its theme location and renders it as links. Unsafe URLs (`javascript:`, `data:`) are
dropped, and links that open in a new tab get `rel="noopener noreferrer"`.

```tsx
import { WpMenu } from 'wp-react';

<WpMenu location="primary" className="main-nav" />;
```

## The menu endpoint

WordPress core has no public menu endpoint: `/wp/v2/menu-locations` and `/wp/v2/menu-items` require an administrator
login. `<WpMenu>` reads `/wp-json/menus/v1/locations/<location>`, which you provide in one of two ways.

### Option 1: plugin

Install and activate the free **WP-REST-API V2 Menus** plugin. `/wp-json/menus/v1/locations` then lists your locations.

### Option 2: snippet

Add this to your theme's `functions.php`, or with the Code Snippets plugin. It registers the same route, public and
read-only, with the response shape `<WpMenu>` expects.

```php
// functions.php (or a "Code Snippets" snippet): a public, read-only menu endpoint for wp-react.
add_action('rest_api_init', function () {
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

## Location keys

The `location` prop is the key from your theme's `register_nav_menus()`, for example `primary` or `menu-1`. Assign a
menu to it in **Appearance → Menus → Manage Locations**. Block themes (Twenty Twenty-Three and later) keep menus in
the Navigation block and have no classic locations.

## Errors

If the menu cannot be loaded, visitors see a short message, and the cause and fix are logged to the browser console.
Requests that fail with a 4xx status are not retried.

| `reason`    | Cause                                                                               |
| ----------- | ----------------------------------------------------------------------------------- |
| `no-route`  | WordPress answered `rest_no_route`: the plugin or snippet above is missing.         |
| `not-found` | The endpoint exists but no menu is assigned to this location (or the key is wrong). |
| `error`     | Anything else: network, server error, permissions.                                  |

Render your own fallback:

```tsx
<WpMenu
  location="primary"
  loadingFallback={<NavSkeleton />}
  errorFallback={(info) => (info.reason === 'not-found' ? null : <p>Menu unavailable</p>)}
/>
```

`describeMenuError(error, location)` returns the same `{ reason, message }` for your own menu code.
