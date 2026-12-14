---
title: useApiClient
description: 'useApiClient hook reference: get an authenticated Axios client with automatic token refresh and request/response interceptors.'
---

# useApiClient

`useApiClient` returns the shared, authenticated `WpRestClient` of the nearest `WpConfigProvider`. Every hook in wp-react uses the same client.

## Basic Usage

```tsx
import { useEffect, useState } from 'react';
import { useApiClient, type WpUser } from 'wp-react';

function UserProfile() {
  const client = useApiClient();
  const [user, setUser] = useState<WpUser | null>(null);

  useEffect(() => {
    // Methods resolve to the response body directly.
    client.get<WpUser>('/wp/v2/users/me').then(setUser);
  }, [client]);

  if (!user) return <div>Loading...</div>;
  return <div>Welcome, {user.name}!</div>;
}
```

## Methods

| Method                                          | Returns                                              |
| ----------------------------------------------- | ---------------------------------------------------- |
| `get<T>(endpoint, params?, config?)`            | `Promise<T>`                                         |
| `getWithMeta<T>(endpoint, params?, config?)`    | `Promise<{ data: T; headers; total?; totalPages? }>` |
| `post<T>(endpoint, data?, config?)`             | `Promise<T>`                                         |
| `put<T>` / `patch<T>(endpoint, data?, config?)` | `Promise<T>`                                         |
| `delete<T>(endpoint, config?)`                  | `Promise<T>`                                         |

`config` accepts any axios option plus `skipAuth` (don't send the token) and `skipAuthRefresh` (don't refresh on 401).

## Features

- **Scoped token attachment**: `Authorization: Bearer <token>` is added only to requests for the configured WordPress origins (`restUrl`, `graphqlUrl`, `authUrl`, `refreshUrl`, `trustedOrigins`). Requests to any other host never receive the token or cookies.
- **Token refresh**: on a `401`, the token is refreshed once (concurrent requests share the refresh) and the request is retried once. If the refresh fails, the session is cleared.
- **Consistent errors**: every failure rejects with a `WpApiError` (`status`, `code`, `data`, `message`).
- **Stable**: the same instance is returned on every render, so it is safe in dependency arrays.

## Example: Error Handling

```tsx
import { useApiClient, WpApiError } from 'wp-react';

function CustomData() {
  const client = useApiClient();

  const load = async () => {
    try {
      return await client.get('/my-plugin/v1/data');
    } catch (error) {
      if (error instanceof WpApiError && error.status === 403) {
        // not allowed
      }
      throw error;
    }
  };

  return <button onClick={load}>Load</button>;
}
```

## Example: POST Request with Authentication

```tsx
import { useApiClient } from 'wp-react';

function CreatePost() {
  const client = useApiClient();

  const handleCreate = async () => {
    const post = await client.post<{ id: number }>('/wp/v2/posts', {
      title: 'My New Post',
      content: 'Hello, world!',
      status: 'draft',
    });
    console.log('Created post', post.id);
  };

  return <button onClick={handleCreate}>Create Post</button>;
}
```

## Requirements

- Wrap your app in `WpConfigProvider` (or call `initializeWpReact()`) to set `restUrl`.
- Wrap it in `WpAuthProvider` to log in; the client sends the token whenever one is stored.

## Next Steps

- [useAuth](/docs/hooks/use-auth) — Access authentication state
- [usePosts](/docs/hooks/use-posts) — Fetch posts (uses client internally)
- [Hooks Overview](/docs/hooks/overview) — All available hooks
