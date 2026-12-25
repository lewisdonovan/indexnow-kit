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

Inputs: `key`, `urls`, `url-file`, `sitemap`, `sitemap-file`, `state-file`, `endpoint`, `dry-run`.
Outputs: `submitted-count`, `status`. All URLs in one run must share one host.
Set `dry-run: "true"` to preview a submission without sending it.
