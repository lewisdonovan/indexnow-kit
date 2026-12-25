# Releasing indexnow-kit

Releases are automated with semantic-release on push to `main` (see `.github/workflows/release.yml`).
The first publish needs Lewis's npm account, because npm trusted publishing must be set up once.

## First publish (3 steps)

1. Log in to npm as `lewisdonovan` and publish the first version manually from a clean checkout:
   `npm ci && npm run build && npm publish --access public` (or let CI do it after step 2 and 3, if you prefer).
2. On npm, open the `indexnow-kit` package, go to Settings, Trusted Publisher, and add this GitHub repo:
   `lewisdonovan/indexnow-kit`, workflow `.github/workflows/release.yml`.
3. Push a conventional commit to `main` (for example `feat: initial release`).
   CI will then version, tag, publish to npm with provenance, and create a GitHub Release automatically.

After that, releases happen on every conventional commit to `main`: `fix:` for patch, `feat:` for minor,
and a `BREAKING CHANGE:` footer for major. Do not publish to npm by hand after step 3.
