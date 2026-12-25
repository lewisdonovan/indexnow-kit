# Releasing indexnow-kit

Releases are automated with semantic-release on push to `main` (see `.github/workflows/release.yml`).
The release job is guarded by the repository variable `RELEASE_ENABLED` and is skipped until it is `true`,
so the first merge to `main` does not leave a red run before the first-publish setup is done.

## First publish

1. Log in to npm as `lewisdonovan` and publish the first version manually from a clean checkout:
   `npm install --ignore-scripts && npm run build && npm publish --access public`
   (a `package-lock.json` is not yet committed, so `npm ci` is not available).
2. On npm, open the `indexnow-kit` package, go to Settings, Trusted Publisher, and add this GitHub repo:
   `lewisdonovan/indexnow-kit`, workflow `.github/workflows/release.yml`.
3. Set the repository variable `RELEASE_ENABLED` to `true`
   (GitHub, Settings, Secrets and variables, Actions, Variables, New repository variable).
   Until this is set, `release.yml` skips on every push to `main`.
4. Push a conventional commit to `main` (for example `feat: initial release`).
   CI will then version, tag, publish to npm with provenance via trusted publishing
   (Node 22 plus the latest npm CLI, which supports npm OIDC), and create a GitHub Release automatically.
   A `v1`-style major tag is moved to the newest release so `lewisdonovan/indexnow-kit@v1` always works.

After that, releases happen on every conventional commit to `main`: `fix:` for patch, `feat:` for minor,
and a `BREAKING CHANGE:` footer for major. Do not publish to npm by hand after step 4.
