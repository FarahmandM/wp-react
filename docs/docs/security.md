---
title: 'Security checklist'
description: 'What wp-react protects for you, and what to check yourself before a headless WordPress site goes online.'
---

# Security checklist

wp-react takes care of a lot, but a safe site also depends on WordPress, your hosting and your own code. Go through this
page before you go live.

## What wp-react does for you

- HTML from WordPress is cleaned with DOMPurify in every component, and dangerous links (`javascript:`) are removed.
- Login tokens stay in memory and are sent only to the origins in your config.
- Logging out removes cached private data and logs out the other tabs of the browser too.
- Values from web addresses, such as slugs, IDs and post types, cannot change which endpoint is called.
- Preview links and update messages are signed and expire.

## Check your code

- **Your own HTML.** Use `sanitizeHtml` for everything you pass to `dangerouslySetInnerHTML`, and `safeUrl` for links from
  WordPress.
- **Secrets.** Everything in the browser is public, including variables that start with `VITE_`, `NEXT_PUBLIC_` or
  `REACT_APP_`, and the `headers` in the config of `WpConfigProvider`. Use `applicationPassword` and API keys only on a
  server.
- **Permissions.** Hiding a button is not protection. WordPress decides what a user may do, so check permissions in your own
  endpoints with a `permission_callback`.
- **Tokens.** Keep the default `memory`, or use an [HttpOnly cookie](/docs/hooks/use-auth). With `local` or `session`, any
  script on the page can read the token.
- **Private pages.** Never cache pages that were loaded with a password or token on your server.

## Check WordPress

- Use `https` for WordPress and for your site.
- Keep WordPress, its plugins and PHP up to date, and remove plugins you do not use.
- Give people the lowest role they need. Use a separate user with few rights for an application password.
- Limit login attempts, for example with a plugin. The login endpoint can be called by anyone.
- Everything in the public REST API can be read by anyone. Look at `/wp-json/wp/v2/posts` and `/wp-json/wp/v2/users` while
  logged out: is there anything you do not want to show?
- If you use snippets from these docs, compare them with the current version from time to time. Updating the npm package does
  not change them.

## Check your hosting

Send these headers with every page:

```text
X-Frame-Options: SAMEORIGIN
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Strict-Transport-Security: max-age=31536000
```

The first stops other sites from showing your pages in a frame, the last makes browsers always use `https`. The
[Next.js tutorial](/docs/tutorial-nextjs/#_2-create-the-app) shows where to set them in Next.js. A
[Content Security Policy](https://developer.mozilla.org/docs/Web/HTTP/Guides/CSP) is a strong extra protection, but has to
fit your site: images and API requests must be allowed from WordPress.

## Keep it safe

Run this regularly, and update what it reports:

```bash
npm audit
```

Did you find a security problem in wp-react? Please
[report it privately](https://github.com/FarahmandM/wp-react/security/advisories/new), not in a public issue.
