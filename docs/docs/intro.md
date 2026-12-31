---
title: Introduction
description: 'wp-react is a type-safe React toolkit for headless WordPress: type-safe hooks for REST and GraphQL, built-in authentication, caching, and a CLI.'
---

# Introduction

Welcome to **wp-react**, a modern, type-safe React toolkit for building applications powered by WordPress REST and GraphQL APIs.

## Why wp-react?

Building headless WordPress applications often means writing repetitive boilerplate code for API calls, authentication, and state management. wp-react solves this by providing:

- **Type-safe hooks** for common WordPress operations
- **Built-in authentication** support (JWT, OAuth)
- **REST and GraphQL** support in one package
- **Automatic caching** via TanStack Query
- **CLI tools** for configuration and validation

::: tip New here?
A tutorial builds a complete online magazine step by step, from an empty folder to a finished site. Choose
[React with Vite](/docs/tutorial/), the easier start, or [Next.js](/docs/tutorial-nextjs/), rendered on the server.
:::

## Quick Start

### Installation

```bash
npm install wp-react@latest
```

### Basic Usage

```tsx
import { ReactQueryProvider, WpConfigProvider, usePosts } from 'wp-react';

function App() {
  return (
    <ReactQueryProvider>
      <WpConfigProvider
        config={{
          restUrl: 'https://YOUR_WP_WEBSITE/wp-json',
          graphqlUrl: 'https://YOUR_WP_WEBSITE/graphql',
        }}
      >
        <PostList />
      </WpConfigProvider>
    </ReactQueryProvider>
  );
}

function PostList() {
  const { posts, totalPages, totalItems, isLoading, error } = usePosts({
    per_page: 10,
    _embed: true,
  });

  if (isLoading) return <div>Loading posts...</div>;
  if (error) return <div>Error: {error.message}</div>;

  return (
    <div>
      <p>
        Found {totalItems} posts across {totalPages} pages
      </p>
      <ul>
        {posts.map((post) => (
          <li key={post.id}>{post.title.rendered}</li>
        ))}
      </ul>
    </div>
  );
}
```

## Configuration

wp-react uses environment variables for configuration. Use the CLI to set them up:

```bash
npx -p wp-react wp-react-cli init
```

This creates a `.env` file with:

```env
REACT_APP_WP_REST_URL="https://YOUR_WP_WEBSITE/wp-json"
REACT_APP_WP_GRAPHQL_URL="https://YOUR_WP_WEBSITE/graphql"
REACT_APP_JWT_AUTH_URL="https://YOUR_WP_WEBSITE/wp-json/jwt-auth/v1/token"
REACT_APP_CACHE_TTL="300000"
```

`WpConfigProvider` reads these values when your bundler replaces `process.env.REACT_APP_*` at build time: Create React
App does, and webpack with `DefinePlugin`. With Vite or Next.js, pass them in `config`, e.g.
`restUrl: import.meta.env.VITE_WP_REST_URL` or `restUrl: process.env.NEXT_PUBLIC_WP_REST_URL`. The CLI always reads
`.env` itself.

See the [CLI Reference](/docs/cli) for more details.

## What's Next?

- [Explore the Hooks API](/docs/hooks/overview) — Learn about all available hooks
- [CLI Reference](/docs/cli) — Configure your environment and validate endpoints
- [Authentication Guide](/docs/hooks/use-auth) — Secure your API requests

## Community

- [GitHub Repository](https://github.com/FarahmandM/wp-react)
- [Report Issues](https://github.com/FarahmandM/wp-react/issues)
