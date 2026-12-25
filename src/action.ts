import { appendFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { IndexNowClient } from "./client.js";
import {
  diffSitemap,
  fetchSitemapEntries,
  loadSitemapFile,
  loadState,
  saveState,
} from "./sitemap.js";
import { validateUrls } from "./validate.js";

function input(name: string): string {
  return process.env[`INPUT_${name.replace(/-/g, "_").toUpperCase()}`]?.trim() ?? "";
}

function setOutput(name: string, value: string): void {
  const file = process.env.GITHUB_OUTPUT;
  if (file) {
    appendFileSync(file, `${name}<<EOF\n${value}\nEOF\n`);
  } else {
    process.stdout.write(`::set-output name=${name}::${value}\n`);
  }
}

async function main(): Promise<void> {
  const key = input("key") || process.env.INDEXNOW_KEY;
  if (!key) throw new Error("Missing required input: key");
  const dryRun = input("dry-run") === "true";
  const endpoint = input("endpoint") || undefined;
  const client = new IndexNowClient(key, { endpoint });

  let urls: string[] = [];
  const inline = input("urls");
  if (inline)
    urls.push(
      ...inline
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean),
    );
  const urlFile = input("url-file");
  if (urlFile)
    urls.push(
      ...(await readFile(urlFile, "utf8"))
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean),
    );
  const sitemap = input("sitemap");
  const sitemapFile = input("sitemap-file");
  let pendingState: { path: string; state: Awaited<ReturnType<typeof loadState>> } | undefined;
  if (sitemap || sitemapFile) {
    const entries = sitemap
      ? await fetchSitemapEntries(sitemap)
      : await loadSitemapFile(sitemapFile);
    const statePath = input("state-file") || ".indexnow-state.json";
    const { changed, state } = diffSitemap(entries, await loadState(statePath));
    urls.push(...changed.map((e) => e.url));
    pendingState = { path: statePath, state };
  }
  if (!urls.length) {
    process.stdout.write("indexnow-kit: no URLs to submit\n");
    setOutput("submitted-count", "0");
    return;
  }
  urls = validateUrls(urls);
  if (dryRun) {
    process.stdout.write(`indexnow-kit: dry run, would submit ${urls.length} URL(s)\n`);
    setOutput("submitted-count", String(urls.length));
    return;
  }
  const result = await client.submit(urls);
  if (pendingState) await saveState(pendingState.path, pendingState.state);
  process.stdout.write(
    `indexnow-kit: submitted ${result.submitted} URL(s), status ${result.status}\n`,
  );
  setOutput("submitted-count", String(result.submitted));
  setOutput("status", String(result.status));
}

main().catch((err: unknown) => {
  process.stderr.write(`::error::${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
