---
title: useAuth
description: 'useAuth hook reference: access authentication state, user info, token, and refresh capabilities in your React components.'
---

# useAuth

The `useAuth` hook exposes the current authentication state and methods from the `WpAuthProvider` context.

## Basic Usage

```tsx
import { useAuth } from 'wp-react';

function AuthStatus() {
  const auth = useAuth();

  if (auth.isLoading) return <p>Loading auth...</p>;
  if (auth.error) return <p>Auth error: {auth.error.message}</p>;

  return auth.isAuthenticated ? (
    <div>
      <p>Welcome, {auth.user?.name}!</p>
      <button onClick={auth.logout}>Sign out</button>
    </div>
  ) : (
    <button onClick={() => auth.login({ username: 'user', password: 'pass' })}>Sign in</button>
  );
}
```

## Return Values

| Property          | Type                             | Description                                                                                                 |
| ----------------- | -------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `user`            | `WpUser \| null`                 | The current user (loaded from `/wp/v2/users/me`)                                                            |
| `isAuthenticated` | `boolean`                        | Whether a user is logged in                                                                                 |
| `isLoading`       | `boolean`                        | True while logging in or restoring a session on page load                                                   |
| `error`           | `string \| undefined`            | The last login error message                                                                                |
| `login`           | `(credentials) => Promise<void>` | Log in with username/password. Sets `error` on failure; does not throw.                                     |
| `logout`          | `() => void \| Promise<void>`    | Clear the tokens, the user and the React Query cache. With `logoutUrl`, also calls it and returns a promise |
| `refreshToken`    | `() => Promise<string \| null>`  | Refresh the access token manually (normally automatic)                                                      |

## Usage with Authentication

### Login

```tsx
const { login, error, isLoading } = useAuth();

const handleLogin = async () => {
  await login({ username, password });
  // On failure `error` contains a message; on success `isAuthenticated` is true.
};
```

### Logout

```tsx
const { logout } = useAuth();

const handleLogout = () => {
  logout();
  // Redirect to home or login page
};
```

With an HttpOnly refresh cookie (`withCredentials: true`), JavaScript cannot delete the cookie. After `logout()` wp-react
stops using it in this browser, also after a reload, until the next login. The cookie stays valid on the server until it
expires or WordPress revokes it. Set `logoutUrl` to revoke it at logout.

### Logging out on the server

With `logoutUrl`, `logout()` also sends a `POST` request to WordPress, which can revoke the refresh token and delete the
cookie:

```tsx
<WpConfigProvider
  config={{
    restUrl: 'https://cms.example.com/wp-json',
    withCredentials: true,
    logoutUrl: '/wp-react/v1/logout', // relative to the REST root, or an absolute URL
  }}
>
```

The user is logged out in the browser at once, also if WordPress cannot be reached (a warning is logged then). To leave
the page after logging out, wait for the request first: `await logout()`.

The _JWT Auth_ plugin (Useful Team) has no logout endpoint. This code adds one, and needs no extra plugin. Use it in one
of two ways:

- **Code snippet:** copy only the `add_action` call into your theme's `functions.php` or the Code Snippets plugin.
- **Small plugin:** save all of it as `wp-content/plugins/wp-react-logout/wp-react-logout.php` and activate
  **wp-react logout** in Plugins. It then keeps working when you change the theme.

```php
<?php
/**
 * Plugin Name: wp-react logout
 * Description: Lets wp-react's logout() revoke the refresh token of the "JWT Auth" plugin.
 * Version:     1.0.0
 * Requires PHP: 7.4
 */

defined('ABSPATH') || exit;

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

::: warning Use at your own risk
This code is an example, provided as-is under the [MIT License](https://github.com/FarahmandM/wp-react/blob/master/LICENSE), without warranty.
Review it and test it on a staging site before using it in production; you are responsible for the code you run on
your site.
:::

An access token that was already issued keeps working until it expires (10 minutes by default in that plugin), so keep its
lifetime short.

### Token Storage and Sessions

Tokens are kept in memory by default. To keep users logged in across reloads, use an HttpOnly refresh cookie (`withCredentials: true`) or choose `tokenStorage: 'session'` / `'local'`. See [Security & Production Setup](https://github.com/FarahmandM/wp-react#-security--production-setup) for the trade-offs.

```tsx
<WpConfigProvider config={{ restUrl: 'https://cms.example.com/wp-json', withCredentials: true }}>
  <WpAuthProvider>
    <App />
  </WpAuthProvider>
</WpConfigProvider>
```

### Token Refresh

Requests made by the hooks and by `useApiClient` refresh the token automatically on a `401`. If the refresh fails, the user is logged out. You can also refresh manually:

```tsx
const { refreshToken } = useAuth();
const newToken = await refreshToken(); // null if the session could not be refreshed
```

## Integration with useApiClient

```tsx
import { useEffect } from 'react';
import { useAuth, useApiClient } from 'wp-react';

function SecureComponent() {
  const { isAuthenticated } = useAuth();
  const client = useApiClient();

  useEffect(() => {
    if (isAuthenticated) {
      client.get('/wp/v2/users/me?context=edit').then((me) => console.log(me));
    }
  }, [isAuthenticated, client]);

  return <div>...</div>;
}
```

## Next Steps

- [useApiClient](/docs/hooks/use-api-client) — Authenticated API requests
- [usePosts](/docs/hooks/use-posts) — Fetch authenticated content
- [Hooks Overview](/docs/hooks/overview) — All available hooks
