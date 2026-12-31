---
title: '5. The writing desk (Next.js)'
description: 'Next.js tutorial chapter 5: log in with JWT, write articles, upload images with progress, publish and delete.'
---

# 5. The writing desk

![The writing desk](/img/tutorial/desk.webp)

Now your authors can log in, write an article with a picture, publish it and delete it, all from your own site.

## Prepare the login

WordPress needs a plugin for logins from another site. Install **JWT Authentication for WP REST API** and add a long
random secret to `wp-config.php`, above the line "That's all, stop editing":

```php
define('JWT_AUTH_SECRET_KEY', 'put a long random text here');
```

Use a WordPress user with the role **Author** or higher to try this chapter.

::: tip "Authorization header malformed" or logged out at once?
Some hosts remove the login token from requests. The description of the plugin shows the lines to add to `.htaccess`.
:::

## The login form

`useAuth` gives you the user, `login()` and `logout()`. The browser talks to WordPress directly: your Next.js server never
sees the password or the login token, and nothing about a user ends up in a cached page.

```tsx
// components/LoginForm.tsx
'use client';

import { useState, type FormEvent } from 'react';
import { useAuth } from 'wp-react';
import { text } from '@/lib/site';

export function LoginForm() {
  const { login, isLoading, error } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void login({ username, password });
  };

  return (
    <form className="narrow stack" onSubmit={submit}>
      <h1>Log in</h1>
      <label>
        Username
        <input
          required
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </label>
      <label>
        Password
        <input
          required
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </label>
      <button disabled={isLoading}>{isLoading ? 'Logging in…' : 'Log in'}</button>
      {error && <p className="error">{text(error)}</p>}
    </form>
  );
}
```

## Write an article

`useUploadMedia` uploads the picture and reports the progress. Its result has the `id` that the new post needs as
`featured_media`. `useCreatePost` then saves the article.

`toBlocks` turns each paragraph of the text into a Gutenberg paragraph, so the article can be edited in WordPress later.

```tsx
// components/NewArticle.tsx
'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { useCreatePost, useUploadMedia } from 'wp-react';
import { text } from '@/lib/site';

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const toBlocks = (body: string) =>
  body
    .split(/\n{2,}/)
    .filter((paragraph) => paragraph.trim())
    .map((p) => `<!-- wp:paragraph -->\n<p>${escapeHtml(p.trim())}</p>\n<!-- /wp:paragraph -->`)
    .join('\n\n');

export function NewArticle() {
  const router = useRouter();
  const upload = useUploadMedia();
  const create = useCreatePost();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [alt, setAlt] = useState('');

  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const status = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? 'draft';
    create.mutate(
      { title, content: toBlocks(body), status, featured_media: upload.data?.id },
      {
        onSuccess: () => {
          router.refresh();
          form.reset();
          upload.reset();
          setTitle('');
          setBody('');
          setAlt('');
        },
      }
    );
  };

  const error = upload.error ?? create.error;
  return (
    <form className="stack" onSubmit={save}>
      <h2>New article</h2>
      <label>
        Title
        <input required value={title} onChange={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Text (leave an empty line between paragraphs)
        <textarea required rows={8} value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <label>
        What the picture shows, for people who cannot see it
        <input value={alt} onChange={(e) => setAlt(e.target.value)} />
      </label>
      <label>
        Picture
        <input
          type="file"
          accept="image/*"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) upload.mutate({ file, alt });
          }}
        />
      </label>
      {upload.isPending && <progress value={upload.progress} max={100} aria-label="Upload" />}
      {upload.data && <p className="muted">The picture is uploaded.</p>}
      <div style={{ display: 'flex', gap: '1rem' }}>
        <button value="publish" disabled={create.isPending || upload.isPending}>
          Publish
        </button>
        <button value="draft" className="quiet" disabled={create.isPending || upload.isPending}>
          Save draft
        </button>
      </div>
      {error && <p className="error">{text(error.message)}</p>}
    </form>
  );
}
```

## The desk

The desk lists your own articles, drafts included. `useUpdatePost` publishes a draft, `useDeletePost` moves an article to
the trash.

```tsx
// components/Desk.tsx
'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  useAuth,
  useCollection,
  useDeletePost,
  useUpdatePost,
  type WpPostType,
  type WpUser,
} from 'wp-react';
import { text } from '@/lib/site';
import { LoginForm } from './LoginForm';
import { NewArticle } from './NewArticle';

export function Desk() {
  const { user, logout } = useAuth();
  if (!user) return <LoginForm />;
  return (
    <div className="narrow">
      <h1>Good to see you, {user.name}</h1>
      <p>
        <button className="link muted" onClick={() => void logout()}>
          Log out
        </button>
      </p>
      <MyArticles user={user} />
      <NewArticle />
    </div>
  );
}

function MyArticles({ user }: { user: WpUser }) {
  const { items, isLoading, error } = useCollection<WpPostType>('posts', {
    author: user.id,
    status: 'publish,draft',
    per_page: 20,
  });
  const router = useRouter();
  const update = useUpdatePost();
  const remove = useDeletePost();
  const problem = error ?? update.error ?? remove.error;

  // The pages of the site changed too. An error is shown as `problem`.
  const refreshAfter = (change: Promise<unknown>) =>
    change.then(() => router.refresh()).catch(() => {});

  if (isLoading) return <p className="muted">Loading your articles…</p>;
  return (
    <>
      {problem && <p className="error">{text(problem.message)}</p>}
      <ul className="rows">
        {items.map((post) => (
          <li key={post.id}>
            {post.status === 'publish' ? (
              <Link href={`/${post.slug}`}>{text(post.title.rendered)}</Link>
            ) : (
              <span>{text(post.title.rendered)} (draft)</span>
            )}
            <div>
              {post.status === 'draft' && (
                <button
                  className="link label"
                  onClick={() =>
                    refreshAfter(update.mutateAsync({ id: post.id, status: 'publish' }))
                  }
                >
                  Publish
                </button>
              )}
              <button
                className="link muted"
                onClick={() => {
                  if (confirm('Move this article to the trash?'))
                    refreshAfter(remove.mutateAsync({ id: post.id }));
                }}
              >
                Delete
              </button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
```

wp-react refreshes the list by itself. `router.refresh()` does the same for the pages Next.js keeps in the browser.

```tsx
// app/desk/page.tsx
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Desk } from '@/components/Desk';

export const metadata: Metadata = {
  title: 'Desk – Morning Paper',
  robots: { index: false },
};

export default function DeskPage() {
  return (
    <Suspense fallback={<p className="notice">Loading…</p>}>
      <Desk />
    </Suspense>
  );
}
```

Click **Desk**, log in and write something. The comment form below the articles works now, too.

Your new article is in the list, but **not on the home page yet**. The home page is cached, and Next.js does not know that
something changed. The next chapter fixes that.

::: info Why am I logged out after a reload?
wp-react keeps the login in memory only, where other scripts cannot steal it later. To stay logged in safely, use the
_JWT Auth_ plugin with `withCredentials: true`: see [useAuth](/docs/hooks/use-auth).
:::

**More about this:** [useAuth](/docs/hooks/use-auth) · [useUploadMedia](/docs/hooks/use-upload-media) ·
[Mutations](/docs/advanced#mutations-and-comments)

Next: [instant updates, previews and going live](/docs/tutorial-nextjs/launch).
