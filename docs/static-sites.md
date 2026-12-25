# Plain static sites

1. Generate a key and copy the file to your site root:

   ```bash
   npx indexnow-kit key generate --dir .
   ```

2. Deploy the site, then verify the key is reachable:

   ```bash
   npx indexnow-kit key verify --host example.com --key <key>
   ```

3. Submit URLs whenever you publish a change:

   ```bash
   INDEXNOW_KEY=<key> npx indexnow-kit submit https://example.com/index.html https://example.com/about.html
   ```

   Or keep a `urls.txt` file (one URL per line) and use `indexnow submit --file urls.txt`.
   All URLs in one submission must share one host; submit once per host.
