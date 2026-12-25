# indexnow-kit

**Tell search engines when your URLs change — one key, one command, all IndexNow engines.**

[![CI](https://github.com/lewisdonovan/indexnow-kit/actions/workflows/ci.yml/badge.svg)](https://github.com/lewisdonovan/indexnow-kit/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/indexnow-kit)](https://www.npmjs.com/package/indexnow-kit)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

IndexNow lets you notify Bing, Yandex, Seznam and Naver about new or updated URLs in a single request.
indexnow-kit is a TypeScript library, CLI and GitHub Action for that: key generation and verification,
single and bulk submission (up to 10,000 URLs per request), sitemap diffing, and typed errors.
No account, no API key beyond your own IndexNow key.

## 30-second quick start

```bash
npm install -g indexnow-kit
indexnow key generate --dir public        # writes <key>.txt — deploy it at your site root
indexnow submit https://example.com/new-post --key <key>
```

Or from code:

```ts
import { IndexNowClient } from "indexnow-kit";

const client = new IndexNowClient("your-indexnow-key");
await client.submit(["https://example.com/a", "https://example.com/b"]);
```

## CLI

```bash
indexnow submit <url...> [--file urls.txt] [--key <key>] [--endpoint bing] [--dry-run]
indexnow key generate [--dir public]
indexnow key verify --host example.com --key <key>
indexnow sitemap --url https://example.com/sitemap.xml --key <key> --state .indexnow-state.json
indexnow sitemap --file dist/sitemap.xml --key <key> --dry-run
```

Set `INDEXNOW_KEY` and `INDEXNOW_ENDPOINT` instead of passing flags.
Endpoints: `indexnow` (default, `api.indexnow.org`), `bing`, `yandex`, `seznam`, `naver`, or any full URL.
Sitemap mode follows sitemap indexes and submits only URLs that are new or whose `lastmod` changed.

## GitHub Action

```yaml
- uses: lewisdonovan/indexnow-kit@v1
  with:
    key: ${{ secrets.INDEXNOW_KEY }}
    sitemap: https://example.com/sitemap.xml
```

See [docs/github-action.md](docs/github-action.md). Framework recipes:
[Next.js](docs/nextjs.md), [Astro](docs/astro.md), [Hugo](docs/hugo.md),
[static sites](docs/static-sites.md), [Vercel](docs/vercel.md).

## API reference

| Export                                                                         | What it does                                                                                |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| `IndexNowClient`                                                               | `submit(urls)`, `submitUrl(url)`; chunks at 10,000, retries 429/5xx honouring `Retry-After` |
| `submitUrls(key, urls, options)`                                               | One-shot helper                                                                             |
| `generateKey()`, `isValidKey()`, `verifyKey(host, key)`                        | Key lifecycle                                                                               |
| `parseSitemap(xml)`, `fetchSitemapEntries(url)`, `diffSitemap(entries, state)` | Sitemap parsing and diffing                                                                 |
| `loadState` / `saveState`                                                      | Sitemap state file (JSON)                                                                   |
| `ENDPOINTS`, `resolveEndpoint(name)`                                           | Endpoint lookup                                                                             |

Errors are typed: `BadRequestError` (400), `ForbiddenError` (403, key not verified),
`UnprocessableError` (422), `TooManyRequestsError` (429, with `retryAfterSeconds`),
`ValidationError`, `InvalidUrlError`, `MixedHostsError`, `NetworkError`.
All URLs in one submission must share one host. Pass `fetchFn` to inject a mock or custom fetch.

## Comparison

|                        | indexnow-kit | `indexnow-submitter` | `astro-indexnow` | `bojieyang/indexnow-action` |
| ---------------------- | ------------ | -------------------- | ---------------- | --------------------------- |
| Library + CLI + Action | yes          | library              | Astro only       | Action only                 |
| Sitemap diffing        | yes          | no                   | no               | no                          |
| All 5 endpoints        | yes          | partial              | no               | partial                     |
| Typed errors, retries  | yes          | no                   | no               | no                          |
| Framework agnostic     | yes          | yes                  | no               | yes                         |

## FAQ

**Does IndexNow replace Google Search Console?**
No. IndexNow covers Bing, Yandex, Seznam and Naver. Google does not participate; submit to Google separately.

**Do I need an account?**
No. Your IndexNow key is a file at `https://your-site/<key>.txt` containing the key itself.

**What if my key is not verified?**
The endpoint returns 403. Run `indexnow key verify --host example.com --key <key>` and check the file is deployed and reachable.

**Why only new or changed URLs in sitemap mode?**
Resubmitting everything on every deploy wastes quota. The state file stores each URL's `lastmod`;
only new URLs or changed `lastmod` values are submitted.

## Development

```bash
npm install
npm run check   # lint, type check, tests
npm run test:coverage
npm run build
```

Tests use injected mock `fetch` implementations only; CI never calls real IndexNow endpoints.
Releases are automated with semantic-release and npm trusted publishing — see [RELEASING.md](RELEASING.md).

## Sponsors

Free and MIT licensed. If indexnow-kit saves you time, consider sponsoring:
[github.com/sponsors/lewisdonovan](https://github.com/sponsors/lewisdonovan).

## License

MIT © Lewis Donovan
