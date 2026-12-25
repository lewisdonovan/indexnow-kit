# Next.js

Generate a key once and ship the key file with your site:

```bash
npx indexnow-kit key generate --dir public
# Deploy, then check the key is reachable:
npx indexnow-kit key verify --host example.com --key <key>
```

Submit changed pages after a deploy, using the GitHub Action or the CLI:

```bash
INDEXNOW_KEY=<key> npx indexnow-kit submit https://example.com/blog/new-post
```

Or add a `postbuild` script that reads your generated sitemap:

```bash
INDEXNOW_KEY=<key> npx indexnow-kit sitemap --file public/sitemap.xml --state .indexnow-state.json
```

Commit `.indexnow-state.json` (or store it as a workflow artifact) so only new or changed URLs are sent on the next run.
