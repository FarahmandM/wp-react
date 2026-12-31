---
title: '3. Articles and comments'
description: 'Tutorial chapter 3: article pages with Gutenberg blocks, your own block components, SEO tags and comments.'
---

# 3. Articles and comments

![An article in Morning Paper](/img/tutorial/article.webp)

## The article

`Article` shows a post or a page. Three parts do the work:

- `<WpBlocks>` renders the content block by block. For the blocks you name in `components`, it uses your React component:
  here, quotes become large pull quotes. All other blocks are shown as safe HTML.
- `useSeo` collects the title, description and image for search engines and social networks. If you use Yoast SEO, it
  takes them from there.
- `<WpSeo>` puts them in the `<head>`. The address is changed to your site, because the article lives here, not on the
  WordPress site.

```tsx
// src/Article.tsx
import { Link } from 'react-router';
import {
  formatDate,
  useSeo,
  WpBlocks,
  WpImage,
  WpSeo,
  type WpBlockComponentProps,
  type WpPostType,
} from 'wp-react';
import { categoryOf, text } from './lib';

const PullQuote = ({ children }: WpBlockComponentProps) => (
  <figure className="pull-quote">
    <blockquote>{children}</blockquote>
  </figure>
);

export function Article({ post }: { post: WpPostType }) {
  const seo = useSeo(post);
  const url = `${window.location.origin}/${post.slug}`;
  const image = post._embedded?.['wp:featuredmedia']?.[0];
  const category = categoryOf(post);
  const minutes = Math.ceil(text(post.content.rendered).split(/\s+/).length / 220);

  return (
    <article className="article">
      {seo && <WpSeo seo={{ ...seo, canonical: url, openGraph: { ...seo.openGraph, url } }} />}
      <header>
        {category && (
          <Link to={`/category/${category.slug}`} className="label">
            {text(category.name)}
          </Link>
        )}
        <h1>{text(post.title.rendered)}</h1>
        {post.type === 'post' && (
          <p className="muted">
            {post._embedded?.author?.[0]?.name} · {formatDate(post.date)} · {minutes} min read
          </p>
        )}
      </header>
      {image?.source_url && (
        <WpImage image={image} className="cover" sizes="(max-width: 44rem) 100vw, 42rem" priority />
      )}
      <WpBlocks post={post} className="prose" components={{ 'core/quote': PullQuote }} />
    </article>
  );
}
```

::: tip Add the blocks to the REST API
WordPress sends the content as one piece of HTML, without the block structure. Your article looks fine, but `PullQuote` is
not used yet. Add the [snippet from Gutenberg blocks](/docs/blocks#where-the-blocks-come-from) to WordPress, and every
quote uses your component.
:::

## Comments

`useComments` loads the approved comments, `useCreateComment` sends a new one. WordPress accepts comments through its API
only from logged-in users, so visitors get a link to the login, which you add in chapter 5.

Comments are HTML written by strangers. `sanitizeHtml` removes everything dangerous before it goes on the page. Never
use `dangerouslySetInnerHTML` without it.

```tsx
// src/Comments.tsx
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { formatDate, sanitizeHtml, useAuth, useComments, useCreateComment } from 'wp-react';
import { text } from './lib';

export function Comments({ postId }: { postId: number }) {
  const { comments, isLoading } = useComments(postId, { order: 'asc', per_page: 50 });
  if (isLoading) return null;

  return (
    <section className="comments">
      <h2>{comments.length === 1 ? '1 comment' : `${comments.length} comments`}</h2>
      {comments.map((comment) => (
        <div key={comment.id} className="comment">
          <strong>{text(comment.author_name)}</strong>{' '}
          <span className="muted">{formatDate(comment.date)}</span>
          <div dangerouslySetInnerHTML={{ __html: sanitizeHtml(comment.content.rendered) }} />
        </div>
      ))}
      <CommentForm postId={postId} />
    </section>
  );
}

function CommentForm({ postId }: { postId: number }) {
  const { isAuthenticated } = useAuth();
  const create = useCreateComment();
  const [content, setContent] = useState('');

  if (!isAuthenticated) {
    return (
      <p>
        <Link to="/desk" className="label">
          Log in to comment
        </Link>
      </p>
    );
  }

  const send = (event: FormEvent) => {
    event.preventDefault();
    create.mutate({ post: postId, content }, { onSuccess: () => setContent('') });
  };

  return (
    <form className="stack" onSubmit={send} style={{ marginTop: '1.5rem' }}>
      <label>
        Your comment
        <textarea rows={4} required value={content} onChange={(e) => setContent(e.target.value)} />
      </label>
      <button disabled={create.isPending}>Post comment</button>
      {create.error && <p className="error">{text(create.error.message)}</p>}
      {create.data?.status === 'hold' && (
        <p className="muted">Thank you. Your comment appears after we have checked it.</p>
      )}
    </form>
  );
}
```

## The page

In WordPress, posts and pages share the same kind of address: `/hello-world` may be a post, `/about` a page.
So this page looks for a post first, and for a page if there is no such post.

```tsx
// src/ArticlePage.tsx
import { useParams } from 'react-router';
import { usePageBySlug, usePostBySlug } from 'wp-react';
import { Article } from './Article';
import { Comments } from './Comments';

export function ArticlePage() {
  const { slug } = useParams();
  const post = usePostBySlug(slug);
  const page = usePageBySlug(post.isNotFound ? slug : null);
  const entry = post.data ?? page.data;
  const error = post.error ?? page.error;

  if (entry) {
    return (
      <>
        <Article post={entry} />
        {entry.comment_status === 'open' && <Comments postId={entry.id} />}
      </>
    );
  }
  if (error) return <p className="notice">The article could not be loaded: {error.message}</p>;
  if (page.isNotFound) return <p className="notice">This page does not exist.</p>;
  return <p className="notice">Loading…</p>;
}
```

Add its route:

```tsx
// src/App.tsx
import { Route, Routes } from 'react-router';
import { ArticlePage } from './ArticlePage';
import { Layout } from './Layout';
import { PostList } from './PostList';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<PostList lead />} />
        <Route path=":slug" element={<ArticlePage />} />
        <Route path="*" element={<p className="notice">This page does not exist.</p>} />
      </Route>
    </Routes>
  );
}
```

Click an article. Then try the links in your menu: pages open too.

**More about this:** [Gutenberg blocks](/docs/blocks) · [SEO](/docs/advanced#seo)

Next: [search and categories](/docs/tutorial/search).
