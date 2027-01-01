import { defineConfig } from 'vitepress';

const SITE = 'https://wp-react.js.org';
const DESCRIPTION =
  'wp-react is a modern, type-safe React toolkit for headless WordPress with REST and GraphQL support';

export default defineConfig({
  lang: 'en-US',
  title: 'wp-react',
  description: DESCRIPTION,
  // URLs without .html, as before: /docs/intro is served from docs/intro.html.
  cleanUrls: true,
  outDir: './build',
  srcExclude: ['README.md'],
  // Fail the build on broken internal links.
  ignoreDeadLinks: false,
  sitemap: { hostname: SITE },
  appearance: true,
  markdown: {
    languageAlias: { env: 'dotenv' },
  },

  head: [
    ['link', { rel: 'icon', href: '/img/favicon.svg', type: 'image/svg+xml' }],
    ['meta', { name: 'author', content: 'Farahmand Moslemi' }],
    [
      'meta',
      { name: 'google-site-verification', content: 'A7p57RfD_fv7WxtIzXDNrVZqx4IFtjZ4H8OsLIpuEdI' },
    ],
    ['meta', { property: 'og:type', content: 'website' }],
    ['meta', { property: 'og:site_name', content: 'wp-react' }],
    ['meta', { property: 'og:image', content: `${SITE}/img/social-card.png` }],
    ['meta', { name: 'twitter:card', content: 'summary_large_image' }],
    ['meta', { name: 'twitter:image', content: `${SITE}/img/social-card.png` }],
    ['meta', { name: 'theme-color', content: '#21759b', media: '(prefers-color-scheme: light)' }],
    ['meta', { name: 'theme-color', content: '#0a1929', media: '(prefers-color-scheme: dark)' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.googleapis.com' }],
    ['link', { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' }],
    [
      'link',
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@400;500;600&display=swap',
      },
    ],
  ],

  // Per-page canonical URL, og:url, og:title and og:description.
  transformPageData(pageData) {
    const path = pageData.relativePath.replace(/(^|\/)index\.md$/, '$1').replace(/\.md$/, '');
    const url = `${SITE}/${path}`;
    const title = pageData.frontmatter.title ?? pageData.title ?? 'wp-react';
    const description = pageData.frontmatter.description ?? DESCRIPTION;
    pageData.frontmatter.head ??= [];
    pageData.frontmatter.head.push(
      ['link', { rel: 'canonical', href: url }],
      ['meta', { property: 'og:url', content: url }],
      ['meta', { property: 'og:title', content: title }],
      ['meta', { property: 'og:description', content: description }]
    );
  },

  themeConfig: {
    logo: { src: '/img/logo.svg', alt: 'wp-react logo' },

    nav: [
      { text: 'Docs', link: '/docs/intro', activeMatch: '^/docs/' },
      { text: 'Releases', link: 'https://github.com/FarahmandM/wp-react/releases' },
      { text: 'About', link: '/about' },
    ],

    sidebar: {
      '/docs/': [
        {
          text: 'Getting started',
          items: [
            { text: 'Introduction', link: '/docs/intro' },
            { text: 'CLI', link: '/docs/cli' },
            { text: 'SSR, SEO, mutations and custom types', link: '/docs/advanced' },
            { text: 'Menus', link: '/docs/menus' },
            { text: 'Responsive images', link: '/docs/images' },
            { text: 'Gutenberg blocks', link: '/docs/blocks' },
            { text: 'Draft previews', link: '/docs/previews' },
            { text: 'Instant updates (Next.js)', link: '/docs/instant-updates' },
            { text: 'Security checklist', link: '/docs/security' },
          ],
        },
        {
          text: 'Tutorial (Vite)',
          items: [
            { text: '1. Start', link: '/docs/tutorial/' },
            { text: '2. The home page', link: '/docs/tutorial/home' },
            { text: '3. Articles and comments', link: '/docs/tutorial/article' },
            { text: '4. Search and categories', link: '/docs/tutorial/search' },
            { text: '5. The writing desk', link: '/docs/tutorial/desk' },
            { text: '6. Previews and going live', link: '/docs/tutorial/launch' },
          ],
        },
        {
          text: 'Tutorial (Next.js)',
          items: [
            { text: '1. Start', link: '/docs/tutorial-nextjs/' },
            { text: '2. The home page', link: '/docs/tutorial-nextjs/home' },
            { text: '3. Articles and comments', link: '/docs/tutorial-nextjs/article' },
            { text: '4. Search and categories', link: '/docs/tutorial-nextjs/search' },
            { text: '5. The writing desk', link: '/docs/tutorial-nextjs/desk' },
            { text: '6. Instant updates and going live', link: '/docs/tutorial-nextjs/launch' },
          ],
        },
        {
          text: 'Hooks',
          items: [
            { text: 'Overview', link: '/docs/hooks/overview' },
            { text: 'useAuth', link: '/docs/hooks/use-auth' },
            { text: 'usePosts', link: '/docs/hooks/use-posts' },
            { text: 'usePost', link: '/docs/hooks/use-post' },
            { text: 'usePages', link: '/docs/hooks/use-pages' },
            { text: 'useCategories', link: '/docs/hooks/use-categories' },
            { text: 'useUser', link: '/docs/hooks/use-user' },
            { text: 'useMedia', link: '/docs/hooks/use-media' },
            { text: 'useUploadMedia', link: '/docs/hooks/use-upload-media' },
            { text: 'useSearch', link: '/docs/hooks/use-search' },
            { text: 'useGraphQLQuery', link: '/docs/hooks/use-graphql-query' },
            { text: 'useGraphQLPosts', link: '/docs/hooks/use-graphql-posts' },
            { text: 'useApiClient', link: '/docs/hooks/use-api-client' },
            { text: 'useWpConfig', link: '/docs/hooks/use-wp-config' },
          ],
        },
      ],
    },

    search: { provider: 'local' },

    socialLinks: [
      { icon: 'github', link: 'https://github.com/FarahmandM/wp-react' },
      { icon: 'npm', link: 'https://www.npmjs.com/package/wp-react' },
    ],

    editLink: {
      pattern: 'https://github.com/FarahmandM/wp-react/edit/master/docs/:path',
      text: 'Edit this page on GitHub',
    },

    outline: { level: [2, 3] },

    footer: {
      message:
        '<a href="https://github.com/FarahmandM/wp-react/issues">Report an issue</a> · ' +
        '<a href="https://github.com/FarahmandM/wp-react/security/policy">Security policy</a> · ' +
        '<a href="https://github.com/FarahmandM/wp-react/blob/master/LICENSE">Released under the MIT License</a> · ' +
        'Not affiliated with the WordPress Foundation or Meta Platforms, Inc.',
      copyright: `Copyright © ${new Date().getFullYear()} wp-react`,
    },
  },
});
