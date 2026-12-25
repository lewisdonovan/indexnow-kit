# Astro

Astro generates `sitemap.xml` at build time. Use sitemap mode after the build:

```bash
npx indexnow-kit key generate --dir public
npm run build
INDEXNOW_KEY=<key> npx indexnow-kit sitemap --file dist/sitemap-index.xml --state .indexnow-state.json
```

If your build emits a plain `sitemap.xml`, use that path instead. The state file diffs by `lastmod`,
so unchanged pages are skipped. See also the Astro-only `astro-indexnow` package if you want an integration;
indexnow-kit works with any Astro build output and has no framework dependency.
