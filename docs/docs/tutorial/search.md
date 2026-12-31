---
title: '4. Search and categories'
description: 'Tutorial chapter 4: a search page that finds results while you type, and category pages.'
---

# 4. Search and categories

## Search

`useSearch` searches while the visitor types. It waits until they pause, so WordPress does not get a request for every
letter, and keeps the old results on screen until the new ones arrive.

The search words are kept in the address (`/search?q=coffee`), so a search can be shared and the Back button works.

```tsx
// src/SearchPage.tsx
import { Link, useSearchParams } from 'react-router';
import { useSearch } from 'wp-react';
import { toPath } from './lib';

export function SearchPage() {
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const { results, totalItems, searchedTerm, isFetching, error } = useSearch(query, {
    subtype: ['post', 'page'],
    perPage: 20,
  });

  return (
    <div className="narrow">
      <h1>Search</h1>
      <label>
        What are you looking for?
        <input
          type="search"
          autoFocus
          value={query}
          onChange={(e) =>
            setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })
          }
        />
      </label>
      <p className="muted" aria-live="polite">
        {error
          ? `The search failed: ${error.message}`
          : isFetching
            ? 'Searching…'
            : searchedTerm && `${totalItems ?? 0} results for “${searchedTerm}”`}
      </p>
      <ul className="rows">
        {results.map((result) => (
          <li key={result.id}>
            <Link to={toPath(result.url) ?? '/'}>{result.title}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

## Categories

WordPress filters posts by the ID of a category, but the address has its name (`/category/news`). `useCategories` finds
the category first; then the list from chapter 2 shows its posts.

```tsx
// src/CategoryPage.tsx
import { useParams } from 'react-router';
import { useCategories } from 'wp-react';
import { text } from './lib';
import { PostList } from './PostList';

export function CategoryPage() {
  const { slug } = useParams();
  const { categories, isLoading, error } = useCategories({ slug });
  const category = categories[0];

  if (isLoading) return <p className="notice">Loading…</p>;
  if (error) return <p className="notice">The category could not be loaded: {error.message}</p>;
  if (!category) return <p className="notice">There is no such category.</p>;
  return (
    <>
      <title>{`${text(category.name)} – Morning Paper`}</title>
      <h1>{text(category.name)}</h1>
      {category.description && <p className="muted">{text(category.description)}</p>}
      <PostList params={{ categories: category.id }} />
    </>
  );
}
```

Add both routes:

```tsx
// src/App.tsx
import { Route, Routes } from 'react-router';
import { ArticlePage } from './ArticlePage';
import { CategoryPage } from './CategoryPage';
import { Layout } from './Layout';
import { PostList } from './PostList';
import { SearchPage } from './SearchPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<PostList lead />} />
        <Route path="search" element={<SearchPage />} />
        <Route path="category/:slug" element={<CategoryPage />} />
        <Route path=":slug" element={<ArticlePage />} />
        <Route path="*" element={<p className="notice">This page does not exist.</p>} />
      </Route>
    </Routes>
  );
}
```

The reading side of your magazine is complete.

**More about this:** [useSearch](/docs/hooks/use-search) · [useCategories](/docs/hooks/use-categories)

Next: [the writing desk](/docs/tutorial/desk).
