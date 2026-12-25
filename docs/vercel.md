# Vercel deploy hooks

Use a Vercel deploy hook to trigger a GitHub Action that submits changed URLs:

1. In Vercel, create a deploy hook for the production deployment and store its URL as a GitHub secret
   (`VERCEL_DEPLOY_HOOK`), not in the repo.
2. Add a workflow that runs on `workflow_dispatch` (or after a successful deploy):

   ```yaml
   name: IndexNow
   on: workflow_dispatch
   jobs:
     submit:
       runs-on: ubuntu-latest
       steps:
         - uses: lewisdonovan/indexnow-kit@v1
           with:
             key: ${{ secrets.INDEXNOW_KEY }}
             sitemap: https://example.com/sitemap.xml
   ```

3. Store the IndexNow key as `INDEXNOW_KEY` and commit the generated `<key>.txt` file to the site root.

A deploy hook alone does not know which URLs changed; the sitemap diff in the Action does.
