# GitHub Action

```yaml
name: IndexNow
on:
  push:
    branches: [main]
jobs:
  submit:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: lewisdonovan/indexnow-kit@v1
        with:
          key: ${{ secrets.INDEXNOW_KEY }}
          urls: |
            https://example.com/blog/new-post
```

Pin `lewisdonovan/indexnow-kit@v1`: semantic-release creates `v1.0.0`-style tags, and the release
workflow moves the `v1` major tag to the newest release after each publish.

Inputs: `key`, `urls`, `url-file`, `sitemap`, `sitemap-file`, `state-file`, `endpoint`, `dry-run`.
Outputs: `submitted-count`, `status`. All URLs in one run must share one host.
Set `dry-run: "true"` to preview a submission without sending it.

## Persisting the sitemap state file

The `state-file` lives in the runner workspace. Each GitHub Actions run gets a fresh workspace,
so the file is lost between runs unless you persist it. Without persistence, sitemap diffing
re-submits every URL on every run. Cache it with `actions/cache`:

```yaml
- uses: actions/cache@v4
  with:
    path: .indexnow-state.json
    key: indexnow-state-${{ github.ref }}
- uses: lewisdonovan/indexnow-kit@v1
  with:
    key: ${{ secrets.INDEXNOW_KEY }}
    sitemap: https://example.com/sitemap.xml
    state-file: .indexnow-state.json
```

Alternatively, commit the state file to the repository and commit the updated file after the Action runs.
