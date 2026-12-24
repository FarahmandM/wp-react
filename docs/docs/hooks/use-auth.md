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

| Property          | Type                             | Description                                                             |
| ----------------- | -------------------------------- | ----------------------------------------------------------------------- |
| `user`            | `WpUser \| null`                 | The current user (loaded from `/wp/v2/users/me`)                        |
| `isAuthenticated` | `boolean`                        | Whether a user is logged in                                             |
| `isLoading`       | `boolean`                        | True while logging in or restoring a session on page load               |
| `error`           | `string \| undefined`            | The last login error message                                            |
| `login`           | `(credentials) => Promise<void>` | Log in with username/password. Sets `error` on failure; does not throw. |
| `logout`          | `() => void`                     | Clear the tokens, the user and the React Query cache                    |
| `refreshToken`    | `() => Promise<string \| null>`  | Refresh the access token manually (normally automatic)                  |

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
expires or WordPress revokes it.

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
