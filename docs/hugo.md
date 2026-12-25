# Hugo

Hugo generates `sitemap.xml` during `hugo`. Submit only changed URLs after the build:

```bash
npx indexnow-kit key generate --dir static
hugo
INDEXNOW_KEY=<key> npx indexnow-kit sitemap --file public/sitemap.xml --state .indexnow-state.json
```

The generated `<key>.txt` file in `static/` is copied to `public/` on every build, so the key stays verifiable.
