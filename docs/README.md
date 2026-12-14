# wp-react docs

The documentation site at [wp-react.js.org](https://wp-react.js.org), built with [VitePress](https://vitepress.dev).

```bash
npm ci
npm run dev      # local server with hot reload
npm run build    # static site in ./build
npm run preview  # serve the built site
```

- Pages are Markdown files under `docs/` (URL `/docs/<path>`), plus `index.md` (home) and `about.md`.
- Add new pages to the sidebar in `.vitepress/config.mts`.
- Files in `public/` are served as they are (images, `BingSiteAuth.xml`).
- Pushes to `master` are deployed to GitHub Pages by `.github/workflows/docs.yml`.
