---
title: '4. Search and categories (Next.js)'
description: 'Next.js tutorial chapter 4: a search page that finds results while you type, and static category pages.'
---

# 4. Search and categories

## Search

`useSearch` searches while the visitor types. It waits until they pause, so WordPress does not get a request for every
letter, and keeps the old results on screen until the new ones arrive.

The search words are kept in the address (`/search?q=coffee`), so a search can be shared.

```tsx
// components/Search.tsx
'use client';

import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { useSearch } from 'wp-react';
import { toPath } from '@/lib/site';

export function Search() {
  const [query, setQuery] = useState(useSearchParams().get('q') ?? '');
  const { results, totalItems, searchedTerm, isFetching, error } = useSearch(query, {
    subtype: ['post', 'page'],
    perPage: 20,
  });

  const search = (value: string) => {
    setQuery(value);
    window.history.replaceState(null, '', value ? `?q=${encodeURIComponent(value)}` : '/search');
  };

  return (
    <div className="narrow">
      <h1>Search</h1>
      <label>
        What are you looking for?
        <input type="search" autoFocus value={query} onChange={(e) => search(e.target.value)} />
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
            <Link href={toPath(result.url) ?? '/'}>{result.title}</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

```tsx
// app/search/page.tsx
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Search } from '@/components/Search';

export const metadata: Metadata = { title: 'Search – Morning Paper' };

export default function SearchPage() {
  return (
    <Suspense fallback={<p className="notice">Loading…</p>}>
      <Search />
    </Suspense>
  );
}
```

## Categories

A category page is the list from chapter 2 with a filter. WordPress filters by the ID of the category, but the address has
its name, so `findCategory` looks it up. `decodeURIComponent` makes names with other letters work, such as `/category/هنر`.

```tsx
// app/category/[slug]/page.tsx
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PostList } from '@/components/PostList';
import { text } from '@/lib/site';
import { getCategories } from '@/lib/wp';

export const ensureStatic = 'navigation';
export const instant = false;

type Props = PageProps<'/category/[slug]'>;

const findCategory = async (params: Props['params']) => {
  const slug = decodeURIComponent((await params).slug);
  return (await getCategories()).find((category) => decodeURIComponent(category.slug) === slug);
};

export async function generateStaticParams() {
  const categories = await getCategories();
  return categories.map((category) => ({ slug: decodeURIComponent(category.slug) }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const category = await findCategory(params);
  return category ? { title: `${text(category.name)} – Morning Paper` } : {};
}

export default async function CategoryPage({ params }: Props) {
  const category = await findCategory(params);
  if (!category) notFound();
  return (
    <>
      <h1>{text(category.name)}</h1>
      {category.description && <p className="muted">{text(category.description)}</p>}
      <PostList category={category.id} />
    </>
  );
}
```

The reading side of your magazine is complete. The links in your menu work now, too.

**More about this:** [useSearch](/docs/hooks/use-search)

Next: [the writing desk](/docs/tutorial-nextjs/desk).
