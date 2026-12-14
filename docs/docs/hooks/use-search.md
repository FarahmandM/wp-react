---
title: useSearch
description: 'useSearch hook reference: debounced WordPress site search over posts, pages, custom post types and terms with /wp/v2/search.'
---

# useSearch

`useSearch(term, options)` searches the site with `/wp/v2/search`, the endpoint the WordPress search block uses. It
waits until the user stops typing (300 ms by default), skips terms shorter than 2 characters, and keeps the previous
results on screen while the next ones load.

```tsx
import { useState } from 'react';
import { useSearch } from 'wp-react';

function SearchBox() {
  const [input, setInput] = useState('');
  const { results, totalItems, isFetching, isDebouncing, searchedTerm, error } = useSearch(input, {
    subtype: ['post', 'page'],
    perPage: 8,
  });

  return (
    <div role="search">
      <input
        type="search"
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder="Search…"
      />
      {(isDebouncing || isFetching) && <span aria-live="polite">Searching…</span>}
      {error && <p role="alert">{error.message}</p>}
      {searchedTerm && !isFetching && results.length === 0 && (
        <p>No results for “{searchedTerm}”.</p>
      )}
      <ul>
        {results.map((r) => (
          <li key={`${r.type}-${r.id}`}>
            <a href={new URL(r.url).pathname}>{r.title}</a> <small>{r.subtype ?? r.type}</small>
          </li>
        ))}
      </ul>
      {totalItems ? <p>{totalItems} results</p> : null}
    </div>
  );
}
```

`title` is plain text: WordPress sends it as HTML (`Tom &#038; Jerry`), and wp-react removes the markup and decodes
the entities. `url` is the WordPress permalink; map it to your own routes.

Post results have `type: 'post'` and the post type in `subtype` (`post`, `page`, …). Term results (`type: 'term'`)
have the taxonomy in `type` (`category`, `post_tag`, `genre`, …) and no `subtype`.

## Options

| Option      | Default | Description                                                                                  |
| ----------- | ------- | -------------------------------------------------------------------------------------------- |
| `type`      | `post`  | `post` (any searchable post type), `term` (categories, tags, …) or `post-format`.            |
| `subtype`   | any     | Post types or taxonomies, e.g. `'page'` or `['post', 'product']`.                            |
| `perPage`   | 10      | Results per page (max 100).                                                                  |
| `page`      | 1       | Page of results.                                                                             |
| `debounce`  | 300     | Milliseconds to wait after the last change. `0` searches at once.                            |
| `minLength` | 2       | Shorter terms (after trimming) do not search and show no results.                            |
| `params`    |         | Other query parameters, e.g. `{ _embed: true }` to embed the full posts in `_embedded.self`. |
| `enabled`   | `true`  | Set to `false` to pause.                                                                     |

## Return value

| Property       | Description                                                                            |
| -------------- | -------------------------------------------------------------------------------------- |
| `results`      | `WpSearchResult[]`: `id`, `title` (plain text), `url`, `type`, `subtype` (posts only). |
| `totalItems`   | Number of matches (from the `X-WP-Total` header).                                      |
| `totalPages`   | Number of pages.                                                                       |
| `searchedTerm` | The trimmed term the shown results are for; empty when none.                           |
| `isDebouncing` | Waiting for the user to stop typing.                                                   |
| `isLoading`    | The first request for a term, with nothing to show yet.                                |
| `isFetching`   | Any request, also while previous results are still shown.                              |
| `error`        | The request error, if any.                                                             |
| `refetch`      | Search again.                                                                          |

## On the server

```ts
import { QueryClient } from '@tanstack/react-query';
import { fetchSearch } from 'wp-react/server';

const page = await fetchSearch(new QueryClient(), { restUrl: process.env.WP_REST_URL! }, 'hello', {
  subtype: 'post',
  per_page: 10,
});
page.items; // WpSearchResult[]
```

`useDebouncedValue(value, delay)` is exported too, for your own debounced inputs.
