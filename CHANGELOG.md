# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.4.3] - 2027-01-01

### Security

- Cached private data (such as drafts) is now always dropped when a session ends. Before, if the user's profile could not be
  loaded at the start, the next person to log in on the same page could still see it.
- Logging out in one tab logs out the other tabs of the browser and removes their private data. Before, they stayed logged
  in until the token expired.
- IDs are checked before they become part of a request path, also in the server helpers, where a value like `../users/me`
  could call another endpoint with your application password.
- On the server, GraphQL redirects to another origin no longer receive the `headers` from your config (REST: since 2.4.2).
- The CLI removes control characters from server messages before it prints them.
- Updated dependencies: DOMPurify 3.5.3, which makes its clean-up stricter.

### Fixed

- Addresses such as `/blog/,` or `/blog/%20` are "not found". Before, `usePostBySlug`, `fetchPostBySlug` and the other slug
  helpers returned the newest post for them.

### Added

- Docs: a [security checklist](https://wp-react.js.org/docs/security), and protective headers in the Next.js tutorial.

## [2.4.2] - 2026-12-31

### Security

- Docs: the WordPress snippet for the `blocks` field could send visitors parts of a post that WordPress hides: text behind
  a membership plugin or shortcode, and blocks hidden in the editor. If you copied it, replace it with the
  [new version](https://wp-react.js.org/docs/blocks#where-the-blocks-come-from).
- `createRevalidateHandler()` stops reading a message after 1 MB, also when it does not announce its length. Before, anyone
  could make the server read a very large one into memory.
- On the server, a redirect from the REST API to an unknown origin no longer receives the `headers` from your config, which
  may hold an API key. Logins and passwords were already removed.

### Added

- Docs: a [Next.js tutorial](https://wp-react.js.org/docs/tutorial-nextjs/) that builds the magazine with server rendering.

### Fixed

- Docs: the Next.js examples for instant updates and previews work in new Next.js apps, which use Cache Components.

## [2.4.1] - 2026-12-31

### Fixed

- Node.js 22 is supported again. Versions 2.0.0 to 2.4.0 asked for Node.js 24, so on Node.js 22 `npm install wp-react`
  silently installed the old version 1.0.9. If that happened to you, run `npm install wp-react@latest`.

## [2.4.0] - 2026-12-31

### Added

- Draft previews: `usePreview()` shows the post of a WordPress preview link with its unpublished changes, without a
  login. On the server use `fetchPreview()`; `getPreviewParams()` reads the link. The docs have the WordPress snippet that
  makes the Preview button open your site.
- `useUploadMedia()`: upload files to the media library with progress, cancel, alt text and caption.
- Instant updates for Next.js: `createRevalidateHandler()` (`wp-react/server`) receives a signed message when published
  content changes in WordPress, so cached pages can be refreshed at once. The docs have the WordPress snippet that sends
  it.
- Docs: a [tutorial](https://wp-react.js.org/docs/tutorial/) that builds a complete online magazine from scratch.

### Changed

- Updated dependencies: React Query Devtools 5.109.0.
- A cancelled request fails with the message "Request canceled" and the code `ERR_CANCELED`, instead of "No response
  received from server".

## [2.3.1] - 2026-12-25

### Fixed

- Source maps now include the source text. Before, webpack's `source-map-loader` (Create React App) showed "Failed to
  parse source map" warnings, because the package does not contain the source files.

### Changed

- README: the logout endpoint for `logoutUrl` is now included as a code snippet for `functions.php`.
- Updated dependencies: React Query Devtools 5.108.10, inquirer 16.0.3. The package is now built with rollup 5; the built
  code is the same.

## [2.3.0] - 2026-12-24

### Added

- `logoutUrl`: `logout()` calls it so WordPress can revoke the refresh token and delete its HttpOnly cookie. The docs have
  a small plugin that adds such an endpoint for the _JWT Auth_ plugin. `logout()` then returns a promise that resolves
  when that request is done; the user is logged out in the browser at once, as before.
- `<WpMenu nested>` renders submenus as nested lists with WordPress's class names. Works with the _WP-REST-API V2 Menus_
  plugin and the plugin from the docs.
- `buildMenuTree()` turns menu items into a tree for your own menu markup.

## [2.2.2] - 2026-12-24

### Changed

- CLI: `inquirer` updated to 16. Its only breaking change (removal of the prompt `cancel()` method) does not affect
  `wp-react-cli`, which was tested end to end on Node 24 and 26.
- Dependencies updated: `axios` 1.23, `dompurify` 3.5.2, `@opentelemetry/api` 1.10, React Query devtools 5.108.9.

### Security

- `logout()` with an HttpOnly refresh cookie (`withCredentials`) now lasts: before, the next `401` or page reload used the
  cookie to log the user in again. The cookie stays valid on the server; see the README.
- A token refresh, login or session check that finishes after `logout()` no longer brings the session back, and one from a
  previous user no longer replaces or clears the next user's tokens.
- A request that failed with `401` is not repeated with the token of a user who logged in meanwhile.
- `headers` from the config are no longer sent to origins that are not trusted.
- `applicationPassword` is never sent over plain http to a `trustedOrigins` entry.
- `sanitizeHtml` adds `rel="noopener noreferrer"` to links with any target that opens a window, not only `_blank`.
- `<WpBlocks>` drops container styles that load resources through `image-set()` or CSS escapes, and ignores block names
  such as `constructor`.
- `parseBlocks` and `decodeEntities` stay fast on crafted input.
- CLI: a malformed request to the local OAuth callback server no longer stops `wp-react-cli login`.
- Dev dependencies: `semver` updated past GHSA-rfgr-cjwv-66j6 and `parse5` past GHSA-wp8c-jm64-5g84. Neither is shipped
  with the package.

## [2.2.1] - 2026-12-14

### Fixed

These were found by testing every hook, component and CLI command against a real WordPress 7.2 site (with WPGraphQL,
both common JWT plugins and the menu plugin).

- `.env` values never reached browser apps: `WpConfigProvider` checked `typeof process`, which bundlers do not define
  in the browser, so `REACT_APP_*` variables were always empty. They are now read as `process.env.REACT_APP_…`
  expressions that Create React App, webpack `DefinePlugin` and Vite `define` replace. The same applied to
  `NODE_ENV`, so React Query devtools now turn on in development.
- `wp-react-cli check` reported the JWT endpoint as missing (404) on correctly configured sites, because WordPress
  answers `GET` on the POST-only token route with 404. It now sends an empty `POST`, without credentials.
- `logout()` left private data (drafts, private posts) on screen until the components remounted, and "load more"
  restarted from page 1 afterwards. Queries are now emptied and refetched as a visitor, also when a session ends
  because the token refresh failed. `login()` now refetches data loaded before the login.
- With `withCredentials: true` (HttpOnly refresh cookie, e.g. the JWT Auth plugin), refreshing used
  `/jwt-auth/v1/token/refresh`, which only renews the cookie and returns no access token, so sessions were not
  restored on reload and users were logged out when the token expired. Without an explicit `refreshUrl`, the token
  endpoint (`authUrl`) is now used.
- With `withCredentials: true`, every GraphQL request failed in the browser: WPGraphQL answers with
  `Access-Control-Allow-Origin: *`, which browsers refuse for requests with cookies. GraphQL requests now send cookies
  to the same origin only (they authenticate with the access token), and an expired access token is refreshed before
  a GraphQL request, because WPGraphQL ignores it instead of answering 401.
- `useSearch` / `fetchSearch` return titles as plain text (WordPress sends them as HTML, e.g. `Tom &#038; Jerry`).
  `WpSearchResult.subtype` is optional: term results have the taxonomy in `type` and no `subtype`.
- `parseBlocks` keeps the whitespace between top-level blocks as freeform blocks, so it returns exactly what
  WordPress's `parse_blocks()` returns (checked against a fixture from WordPress 7.2).
- Docs: the intro told to run `npx wp-react-cli init`, which outside a project runs an unrelated npm package; it is
  now `npx -p wp-react wp-react-cli init`. Bundler support for `.env` and a JWT plugin comparison were added.
- Docs: the docs site's examples passed `restUrl` / `graphqlUrl` as `WpConfigProvider` props (they belong in
  `config`) and left out `ReactQueryProvider`, so they did not run.

## [2.2.0] - 2026-12-14

### Added

- `<WpBlocks>`: renders Gutenberg content block by block, with your React components for chosen blocks (at any
  depth) and sanitized HTML for the rest. Reads a post's `blocks` REST field (snippet in the docs), `content.raw`, or
  falls back to `content.rendered`. `parseBlocks`, `normalizeBlocks`, `blockToHtml` and `getPostBlocks` are exported.
- `<WpImage>`: `srcset`, `sizes`, `width` and `height` from the image sizes WordPress generates (cropped sizes left
  out), lazy loading, and `size`, `maxWidth`, `priority`, `alt`, `caption` and `imgClassName` props.
  `getImageSrcSet`, `getImageSize` and `getImageCandidates` are exported.
- `useSearch(term, options)`: debounced search with `/wp/v2/search` over posts, pages, custom post types or terms.
  `fetchSearch` for the server and `useDebouncedValue` are exported.
- `useGraphQLQuery` and `useGraphQLMutation`: run any WPGraphQL query or mutation. `fetchGraphQLQuery` /
  `prefetchGraphQLQuery` in `wp-react/server` share its query key. GraphQL errors are `WpGraphQLError`s, and requests
  are cancelled when the query is.
- `WpMedia` type: `media_details.sizes`, `mime_type`, `media_type`. New types `WpMediaSize`, `WpSearchResult`,
  `WpBlock`.
- `<WpMenu>`: `loadingFallback` and `errorFallback` props. Errors are classified (`no-route`, `not-found`, `error`),
  the cause and fix are logged to the console, and 4xx responses are not retried. `describeMenuError` is exported.
- Docs: `<WpMenu>` needs the WP-REST-API V2 Menus plugin or a provided snippet, because WordPress core has no public
  menu endpoint.

### Changed

- `wp-react/server` exports `WpGraphQLClient`, `WpGraphQLError` and `toGraphQLError`. `WpGraphQLClient.request()`
  takes an optional `{ signal }`.
- `<WpMenu>`: links with `target="_blank"` open in a new tab with `rel="noopener noreferrer"`.
- Dependencies: DOMPurify 3.5.1.
- Development: ESLint 10; deprecated test dependencies replaced; Rollup plugins updated (no changes to the published
  package).

## [2.1.0] - 2026-12-13

### Added

- Fetch by slug: `usePostBySlug`, `usePageBySlug`, `useItemBySlug` (any post type). Resolve to `null` with
  `isNotFound` instead of an error when nothing matches.
- `useInfinitePosts` for "load more" and infinite scroll.
- Custom post types, taxonomies and plugin endpoints: `useCollection`, `useCollectionItem`, `useTerms` (with
  `namespace`, e.g. `wc/v3`). Namespaces and rest bases are validated.
- Mutations: `useCreatePost`, `useUpdatePost` (optimistic update with rollback), `useDeletePost` (trash or `force`),
  with cache invalidation. Comments: `useComments`, `useCreateComment`.
- SEO: `getSeo`, `useSeo`, `<WpSeo>` and `toNextMetadata` (Yoast SEO `yoast_head_json`, or a fallback from the post),
  `useRankMathSeo` / `fetchRankMathSeo` (Rank Math headless endpoint), `decodeEntities`, `serializeJsonLd`.
- `wp-react/server`: a React-free entry with `WpRestClient`, `createServerClient`, prefetch helpers that share query keys
  with the hooks (`prefetchPosts`, `prefetchPostBySlug`, `fetchPostBySlug`, `prefetchInfinitePosts`, …) and SEO
  helpers, for Next.js server components, Remix loaders, Astro and scripts.
- Query keys and query definitions are exported (`wpKeys`, `postsQuery`, …) for invalidation and custom prefetching.
- Server-side authentication with WordPress Application Passwords (`applicationPassword`), https only, refused in the
  browser and by `WpConfigProvider`.
- Types: `WpTerm`, `WpComment`, `WpCreateCommentInput`, `WpSeoData`, `YoastHeadJson`; `WpPost` now includes `date`,
  `status`, `author`, `categories`, `tags`, `yoast_head_json`, `acf` and more.

### Security

- On the server, `WpRestClient` and `WpGraphQLClient` no longer attach or refresh tokens from token storage, which a
  server shares across all requests. Opt in with `useStoredToken: true`.

### Fixed

- Docs and CLI help now use `npx -p wp-react wp-react-cli`. The short `npx wp-react-cli` runs an unrelated npm
  package of that name when wp-react is not installed in the current project.
- `WpCategory` had a `title` field; WordPress terms have `name`. It is now an alias of `WpTerm`.

## [2.0.0] - 2026-12-13

> **Upgrade notes.** This release contains security fixes that change defaults.
>
> - Tokens are now kept **in memory** by default instead of `localStorage`, so users are logged out on reload unless you
>   configure `withCredentials: true` (HttpOnly refresh cookie, recommended) or `tokenStorage: 'session' | 'local'`.
> - `@tanstack/react-query` is now a **peer dependency**: install it in your app (`npm i @tanstack/react-query`).
> - Failed requests reject with `WpApiError` (`status`, `code`, `data`) instead of `AxiosError` / generic `Error`.
>   `error.response.status` still works.
> - `useGraphQLClient()` now returns a `WpGraphQLClient` built from `WpConfigProvider`.
> - `<iframe>` in post content is only kept for allowlisted hosts (YouTube, Vimeo by default; see `configureSanitizer`).

### Security

- The access token is only attached to requests for the configured WordPress origins; requests to any other host never
  receive the `Authorization` header or cookies (previously it was sent to any URL).
- Token refresh posted the refresh token to a relative URL, i.e. to the front-end's own server. It now always uses the
  configured WordPress refresh endpoint.
- Tokens are stored in memory by default; configurable via `tokenStorage`. Cookie-based refresh via `withCredentials`.
  Tokens left in `localStorage` by older versions are removed on logout.
- `sanitizeHtml`: iframes restricted to an https host allowlist and always sandboxed; the `allow` attribute (camera,
  microphone, geolocation delegation) and `srcdoc` are removed; `target="_blank"` links get `rel="noopener noreferrer"`;
  uses a private DOMPurify instance so the app's own DOMPurify is not modified.
- `sanitizeHtml` returned HTML **unsanitized** during server-side rendering (DOMPurify has no DOM there); it now escapes
  the input, or sanitizes with a DOM supplied via `configureSanitizer({ window })`.
- `<WpMenu>` and `<WpImage>` reject `javascript:`, `data:` and similar URLs (React 18 rendered them). New `safeUrl()`.
- `logout()` clears the React Query cache so private data does not remain in memory.
- CLI OAuth: PKCE now uses `S256` instead of `plain`, adds and verifies a `state` parameter, URL-encodes parameters,
  sends the token request form-encoded, listens on `127.0.0.1` only (was all interfaces), times out after 5 minutes and
  sends a strict CSP on the callback page.
- CLI no longer prints full tokens; they are masked.
- CLI dependencies are no longer bundled into `dist/cli`, so `npm audit` in consumer projects sees them. `express` was
  replaced by Node's built-in `http` module.
- Publish workflow: install scripts disabled, release tag must match `package.json`, tests run before publishing and
  OIDC publish permission is limited to the publish job. Docs workflow: Pages permissions limited to the deploy job.

### Fixed

- GraphQL client never retried after a token refresh (its own `catch` swallowed the retry signal).
- `useApiClient` could loop forever on repeated `401` responses and refreshed twice per request.
- `lazyGraphQLClient` read the wrong storage key (`access_token`); removed in favor of `WpGraphQLClient`.
- `useGraphQLPosts` ignored `WpConfigProvider` and only read the global config.
- Login state was lost on reload while tokens remained; `WpAuthProvider` now restores the session on mount, and logs
  the user out when a refresh fails anywhere.
- The logged-in user had `id: 0`; the real user is now loaded from `/wp/v2/users/me`.
- `wp-react-cli init` deleted every variable in the `.env` file that did not start with `REACT_APP_` and did not escape
  values. It now only updates its own keys, keeps comments, validates input and creates the file with `0600`.
- `wp-react-cli check` did not wait for its checks and always exited with 0; it now reports failures with exit code 1.
- `useMedia` used `fetch` without auth or HTTP error handling.
- `get`/`post` and `put`/`delete` handled errors differently; React Query's "don't retry 404" check only worked for some.
- REST URLs given as `.../wp-json/wp/v2` (as `.env.example` and the CLI suggested) produced `/wp/v2/wp/v2/...` URLs.
- `WpConfigProvider` required a `config` prop although the README showed it without one.
- The `headers`, `defaultParams` and `debug` config options were ignored; `cacheTtl` now sets the default stale time.
- Inline `config` objects no longer recreate API clients on every render.
- `initializeWpReact()` returned the literal `'__VERSION__'`.
- Type declarations did not resolve under `moduleResolution: node16/nodenext`, and CommonJS consumers got ESM types.
  Declarations are now bundled into `dist/index.d.ts` and `dist/index.d.cts`.
- Removed the broken root `index.ts` and dead/commented-out code.

### Added

- `WpApiError`, `WpRestClient.fromConfig`, `getWithMeta`, `patch`, `useRestClient`, `usePages` and `useApiClient`
  exports, `createWpQueryClient`, `configureTokenStorage`, `onAuthTokenChange`, `configureSanitizer`, `safeUrl`.
- Config options: `tokenStorage`, `withCredentials`, `trustedOrigins`, `timeout`.
- `ReactQueryProvider` accepts a `client`; devtools are lazy-loaded so they stay out of production bundles.
- Test suite rewritten: 110 tests covering token handling, refresh, origin scoping, sanitization, components, hooks and
  the CLI (including the OAuth callback server), with coverage thresholds.
- CI workflow for pull requests: lint, format check, typecheck, tests (Node 24 and 26, plus React 18), build, package
  checks (`publint`, `are-the-types-wrong`), CLI smoke test and production dependency audit.
- Dependabot updates for GitHub Actions.

### Removed

- Unused dependencies: `follow-redirects`, `@opentelemetry/sdk-trace-web`, `@types/inquirer` (runtime), `express`,
  `tsc-alias`.

### Documentation site and tooling

#### Added

- Launched documentation site powered by Docusaurus, live at `wp-react.js.org`.
- Added GitHub Pages workflow to automatically build and deploy the docs on push to `master`.
- Added trademark disclaimer clarifying wp-react is not affiliated with WordPress Foundation or Meta Platforms, Inc.
- Added Google Search Console and Bing Webmaster Tools verification.
- Added comprehensive SEO, Open Graph, and Twitter Card meta tags.
- Added an "About" page (`/about`) detailing the creator's background across CMS and frontend ecosystems.
- Added `homepage` field to `package.json` and a prominent docs link in the README.

#### Changed

- Upgraded development runtime to Node 26 in preparation for LTS release.
- Updated GitHub Actions workflows to use Node 26.
- Refined package description to accurately reflect the library as a "type-safe" toolkit.
- Rebranded documentation theme colors to match the wp-react logo (WordPress blue / React cyan).
- Loaded custom web fonts (Inter, Space Grotesk, JetBrains Mono) for improved documentation typography.
- Configured Dependabot to ignore the `docs/` directory and hold back on ESLint 10 / TypeScript 7 due to ecosystem incompatibilities.

#### Fixed

- Updated `jest.config.ts` to use Node 22+ compliant JSON imports (`with { type: 'json' }`) to resolve parsing errors in newer Node runtimes.
- Fixed Jest `moduleNameMapper` to align with updated TypeScript path resolution.

#### CI/CD

- Updated GitHub Actions to `v7` and CodeQL to `v4` to resolve Node 20 deprecation warnings.
- Configured CodeQL to scan both TypeScript source code and GitHub Actions workflows for vulnerabilities.
- Configured Dependabot to only monitor the root `package.json` to prevent conflicts with the documentation site.
- Configured Dependabot to ignore `eslint@10.x`, `@eslint/js@10.x`, and `typescript@7.x` until the broader ecosystem supports them.

#### Dependencies

- Held `@opentelemetry/api` at 1.9.1 due to SDK peer dependency constraint.
- Resolved `brace-expansion` DoS advisory via lockfile re-resolution.
- Removed redundant direct devDependencies on `@typescript-eslint/parser` and `@typescript-eslint/eslint-plugin`; both are provided by `typescript-eslint`.
- Upgraded `typescript-eslint` to 8.74.0.
- Upgraded `jest` and `@types/jest` to the latest versions.
- Upgraded `open` to 11.0.4.
- Upgraded `@testing-library/jest-dom` to 8.0.0.
- Upgraded `jest-environment-jsdom` to 30.5.2 and `@testing-library/react` to 16.3.3.
- Upgraded `rollup` to 4.70.2.
- Upgraded `@rollup/plugin-commonjs` to 29.1.0.
- Upgraded `@rollup/plugin-typescript` to 12.3.1.
- Upgraded `@rollup/plugin-alias` to 6.0.1.
- Upgraded `@rollup/plugin-json` to 6.2.0.
- Upgraded `typescript` to 6.0.3 and modernized `tsconfig.json` paths to resolve deprecation warnings.
- Upgraded `dotenv` to 18.0.10.
- Upgraded `@opentelemetry/sdk-trace-web` to 2.12.0.
- Upgraded `ts-jest` to 29.4.15.
- Upgraded `prettier` to 3.10.2.
- Upgraded `@tanstack/react-query` and `@tanstack/react-query-devtools` to 5.108.7.
- Upgraded `tsc-alias` to 1.9.12.
- Upgraded `axios` to 1.21.1.
- Upgraded `react`, `react-dom` to 19.3.1.
- Upgraded `@types/react` to 19.3.3.
- Upgraded `@types/react-dom` to 19.3.0.
- Upgraded `inquirer` to 15.0.0.
- Upgraded `@types/node` to 26.6.11.
- Upgraded `express` to 5.3.0.
- Upgraded `tslib` to 2.9.1.
- Upgraded `dompurify` to 3.5.0.
- Upgraded `ws` to 8.23.1.
- Upgraded `terser` to 5.51.4.
- Upgraded `cross-spawn` to 7.1.2 in root and docs
- Upgraded `http-proxy-middleware` to 2.0.12 in docs
- Upgraded `follow-redirects` to 1.16.3 in both root and docs.

## [1.0.9] - 2026-08-14

### Security

- Upgraded `js-yaml` to `^4.3.1` via `overrides` to patch quadratic CPU consumption vulnerability (CVE-2026-59870).
- Upgraded `dompurify` to `^3.4.13` to patch XSS vulnerability via IN_PLACE hook removal.
- Upgraded `brace-expansion` to `^1.1.18` via `overrides` to patch DoS via unbounded expansion length.
- Removed deprecated `@types/dompurify` as DOMPurify v3+ ships with built-in TypeScript definitions.

### CI/CD & Infrastructure

- Implemented GitHub Actions Trusted Publishing (OIDC) for secure, tokenless automated releases.
- Added cryptographic build provenance (`--provenance`) to all future npm releases.
- Updated GitHub Actions workflow to use Node.js 24 for compatibility with modern npm engines.
- Cleaned up `.gitignore` to properly track dotfiles and configuration.

### Repository Health & DX

- Added `.env.example` to provide a clear template for CLI configuration.
- Configured GitHub Community Health files: Issue templates, PR templates, and Security policy (`SECURITY.md`).

## [1.0.7] - 2026-08-24

### Security

- Upgraded `axios` to `^1.18.0` to patch a high-severity prototype pollution vulnerability in the Node.js HTTP adapter (GHSA-gcfj-64vw-6mp9).

## [1.0.6] - 2026-07-05

### Added

- Added professional `shields.io` badges (Downloads, Bundle Size and TypeScript) to README.

### Security

- Override form-data to ^4.0.6 for CRLF injection protection.

## [1.0.5] - 2026-06-15

### Changed

- Updated README.md to use generic `YOUR_WP_WEBSITE` placeholders for better clarity.

## [1.0.4] - 2026-06-14

### Added

- Added `.prettierrc` and `.prettierignore` for consistent, automated code formatting.
- Added `.editorconfig` to ensure consistent indentation and line endings across all code editors.

## [1.0.3] - 2026-06-14

### Added

- Configured ESLint 9 with modern Flat Config (`eslint.config.mjs`) for better TypeScript/React support.

### Changed

- Relaxed strict ESLint rules (`no-explicit-any`, `no-unused-vars`) to reduce noise in external API integration files.

## [1.0.2] - 2026-06-14

### Changed

- Improved `package.json` description for better clarity and npm search visibility.
- Optimized `keywords` array to include high-intent search terms (`headless`, `typescript`, `react-query`, `jwt`).

## [1.0.1] - 2026-06-14

### Changed

- Updated README.md to use generic `YOUR_WEBSITE` placeholders for better clarity.
- Added `.npmrc` to `.gitignore` for improved security.

## [1.0.0] - 2026-06-13

### Added

- Core REST API client built on Axios with automatic retry logic.
- Full GraphQL client implementation with token refresh support.
- `WpAuthProvider` for seamless JWT authentication and session management.
- React Query hooks for posts, pages, users, media, and categories (`usePosts`, `useMedia`, etc.).
- Secure HTML sanitization utilities using DOMPurify.
- Complete, exported TypeScript type definitions for all hooks and components.
- `wp-react-cli` for terminal-based environment bootstrapping and endpoint testing.

### Changed

- Restructured project architecture for better modularity and tree-shaking.
- Upgraded and optimized Rollup bundling configuration for smaller production bundles.

### Fixed

- Resolved path alias resolution issues in production builds.
- Corrected type declarations for embedded WordPress resources (e.g., `_embedded` author data).
