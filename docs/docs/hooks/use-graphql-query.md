---
title: useGraphQLQuery
description: 'useGraphQLQuery and useGraphQLMutation: run any WPGraphQL query or mutation with caching, typed results and server-side prefetching.'
---

# useGraphQLQuery

`useGraphQLQuery<T>(query, variables, options)` runs any WPGraphQL query, cached by React Query. It uses
`graphqlUrl` from your config (`WP_GRAPHQL_URL`) and the logged-in user's token.

```tsx
import { gql } from 'graphql-request';
import { useGraphQLQuery } from 'wp-react';

const POST_BY_SLUG = gql`
  query PostBySlug($slug: ID!) {
    post(id: $slug, idType: SLUG) {
      title
      date
      author {
        node {
          name
        }
      }
    }
  }
`;

interface PostBySlug {
  post: { title: string; date: string; author: { node: { name: string } } } | null;
}

function PostHeader({ slug }: { slug: string }) {
  const { data, isLoading, error } = useGraphQLQuery<PostBySlug>(POST_BY_SLUG, { slug });

  if (isLoading) return <p>Loading…</p>;
  if (error) return <p role="alert">{error.message}</p>;
  if (!data?.post) return <p>Not found</p>;
  return (
    <h1>
      {data.post.title} <small>by {data.post.author.node.name}</small>
    </h1>
  );
}
```

The query can be a string or a `gql` document. The third argument takes React Query options (`enabled`, `staleTime`,
`select`, …). The query does not run while `graphqlUrl` is not set.

## Errors

Errors are `WpGraphQLError`s. `message` is the first GraphQL error message, `errors` holds all of them, `status` the
HTTP status and `data` the partial data, if any.

```ts
import { WpGraphQLError } from 'wp-react/server';

if (error instanceof WpGraphQLError) console.log(error.status, error.errors);
```

## Mutations

```tsx
import { useGraphQLMutation, wpKeys } from 'wp-react';

const CREATE_POST = `
  mutation CreatePost($title: String!) {
    createPost(input: { title: $title, status: DRAFT }) { post { id } }
  }
`;

function NewDraft() {
  const create = useGraphQLMutation<{ createPost: { post: { id: string } } }, { title: string }>(
    CREATE_POST,
    {
      invalidate: [wpKeys.graphql()], // refetch every GraphQL query afterwards
    }
  );
  return <button onClick={() => create.mutate({ title: 'Untitled' })}>New draft</button>;
}
```

Most mutations need a logged-in user.

## Server-side rendering

`fetchGraphQLQuery` and `prefetchGraphQLQuery` from `wp-react/server` use the same query key, so
`useGraphQLQuery` renders the data after hydration without another request:

```ts
import { QueryClient, dehydrate } from '@tanstack/react-query';
import { fetchGraphQLQuery } from 'wp-react/server';

const queryClient = new QueryClient();
const data = await fetchGraphQLQuery<PostBySlug>(
  queryClient,
  { graphqlUrl: process.env.WP_GRAPHQL_URL! },
  POST_BY_SLUG,
  { slug: 'hello-world' }
);
const dehydratedState = dehydrate(queryClient);
```

Pass the same query (string or document) and variables on both sides.
