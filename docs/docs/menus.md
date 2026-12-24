---
title: Menus
description: 'Render WordPress menus with WpMenu: submenus, the menu endpoint it needs, finding location keys, and handling errors.'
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

### Option 2: your own small plugin

This plugin needs nothing else. Save it as `wp-content/plugins/wp-react-menus/wp-react-menus.php` and activate
**wp-react menus** in Plugins. It does two things:

1. Registers menu locations. Headless sites often run a theme that has none (block themes have none at all).
2. Registers the same route as the plugin in option 1, public and read-only, with the response shape `<WpMenu>`
   expects. `/wp-json/menus/v1/locations` lists your location keys.

If your theme already has the locations you need, delete step 1. To use your theme's `functions.php` or the Code
Snippets plugin instead, copy only the two `add_action` calls.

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

::: warning Use at your own risk
This code is an example, provided as-is under the [MIT License](https://github.com/FarahmandM/wp-react/blob/master/LICENSE), without warranty.
Review it and test it on a staging site before using it in production; you are responsible for the code you run on
your site.
:::

## Location keys

The `location` prop is the key from your theme's `register_nav_menus()`, for example `primary` or `menu-1`. Assign a
menu to it in **Appearance → Menus → Manage Locations**. Block themes (Twenty Twenty-Three and later) have no locations
of their own; once the plugin above registers them, the Menus screen appears there too.

## Submenus

Add `nested` to render submenus as nested lists, to any depth:

```tsx
<WpMenu location="primary" className="main-nav" nested />
```

```html
<nav class="main-nav">
  <ul class="menu">
    <li class="menu-item menu-item-has-children">
      <a href="/shop">Shop</a>
      <ul class="sub-menu">
        <li class="menu-item"><a href="/shop/shoes">Shoes</a></li>
      </ul>
    </li>
    <li class="menu-item"><a href="/about">About</a></li>
  </ul>
</nav>
```

The class names are the ones WordPress themes use. wp-react adds no styles; this makes a simple dropdown that also opens
with the keyboard:

```css
.main-nav ul {
  list-style: none;
  margin: 0;
  padding: 0;
}
.main-nav .menu {
  display: flex;
  gap: 1rem;
}
.main-nav li {
  position: relative;
}
.main-nav .sub-menu {
  position: absolute;
  display: none;
}
.main-nav li:hover > .sub-menu,
.main-nav li:focus-within > .sub-menu {
  display: block;
}
```

Without `nested`, the links are rendered in one row without lists. Submenu items are then part of that row with the
plugin from option 2, and left out with the one from option 1.

For your own markup, `buildMenuTree(menu.items)` returns the items with their submenus in `children`.

## Errors

If the menu cannot be loaded, visitors see a short message, and the cause and fix are logged to the browser console.
Requests that fail with a 4xx status are not retried.

| `reason`    | Cause                                                                               |
| ----------- | ----------------------------------------------------------------------------------- |
| `no-route`  | WordPress answered `rest_no_route`: the plugin from option 1 or 2 is missing.       |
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
