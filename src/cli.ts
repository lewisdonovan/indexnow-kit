import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { IndexNowClient } from "./client.js";
import { generateKey, keyFileContent, keyFileName, verifyKey } from "./key.js";
import {
  diffSitemap,
  fetchSitemapEntries,
  loadSitemapFile,
  loadState,
  saveState,
} from "./sitemap.js";
import { validateUrls } from "./validate.js";

declare const __VERSION__: string;
const VERSION = typeof __VERSION__ === "undefined" ? "unknown" : __VERSION__;

const HELP = `indexnow - submit URLs to IndexNow

Usage:
  indexnow submit <url...> [--file <path>] [--key <key>] [--endpoint <name|url>] [--key-location <url>] [--dry-run]
  indexnow key generate [--host <host>] [--dir <dir>] [--out <path>]
  indexnow key verify --host <host> [--key <key>]
  indexnow sitemap (--url <url> | --file <path>) --key <key> [--state <path>] [--endpoint <name|url>] [--dry-run]

Env: INDEXNOW_KEY, INDEXNOW_ENDPOINT
`;

function parseArgs(argv: string[]): {
  positional: string[];
  flags: Record<string, string | boolean>;
} {
  const positional: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const name = arg.slice(2);
      const next = argv[i + 1];
      if (name === "dry-run" || name === "help") {
        flags[name] = true;
      } else if (next && !next.startsWith("--")) {
        flags[name] = next;
        i++;
      } else {
        flags[name] = true;
      }
    } else {
      positional.push(arg);
    }
  }
  return { positional, flags };
}

function flagString(
  flags: Record<string, string | boolean>,
  name: string,
  fallback?: string,
): string | undefined {
  const value = flags[name];
  return typeof value === "string" ? value : fallback;
}

function clientFrom(flags: Record<string, string | boolean>): IndexNowClient {
  const key = flagString(flags, "key") ?? process.env.INDEXNOW_KEY;
  if (!key) throw new Error("Missing --key or INDEXNOW_KEY");
  return new IndexNowClient(key, {
    endpoint: flagString(flags, "endpoint") ?? process.env.INDEXNOW_ENDPOINT,
    keyLocation: flagString(flags, "key-location"),
  });
}

async function readUrlFile(path: string): Promise<string[]> {
  return (await readFile(path, "utf8"))
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

export async function runCli(argv: string[]): Promise<number> {
  const [command, sub] = argv;
  try {
    if (!command || command === "help" || command === "--help" || command === "-h") {
      process.stdout.write(HELP);
      return 0;
    }
    if (command === "version" || command === "--version" || command === "-v") {
      process.stdout.write(`${VERSION}\n`);
      return 0;
    }
    if (command === "submit") {
      const { positional, flags } = parseArgs(argv.slice(1));
      const urls = [...positional];
      const file = flagString(flags, "file");
      if (file) urls.push(...(await readUrlFile(file)));
      if (!urls.length) throw new Error("Provide at least one URL or --file");
      validateUrls(urls);
      if (flags["dry-run"]) {
        process.stdout.write(`Dry run: would submit ${urls.length} URL(s)\n`);
        return 0;
      }
      const result = await clientFrom(flags).submit(urls);
      process.stdout.write(
        `Submitted ${result.submitted} URL(s) in ${result.batches} batch(es), status ${result.status}\n`,
      );
      return 0;
    }
    if (command === "key" && sub === "generate") {
      const { flags } = parseArgs(argv.slice(2));
      const key = generateKey();
      const out = flagString(flags, "out");
      const dir = flagString(flags, "dir") ?? ".";
      const path = out ?? join(dir, keyFileName(key));
      await mkdir(dirname(path), { recursive: true });
      await writeFile(path, keyFileContent(key), "utf8");
      process.stdout.write(`Key: ${key}\nWrote ${path}\n`);
      return 0;
    }
    if (command === "key" && sub === "verify") {
      const { flags } = parseArgs(argv.slice(2));
      const host = flagString(flags, "host");
      const key = flagString(flags, "key") ?? process.env.INDEXNOW_KEY;
      if (!host || !key) throw new Error("key verify needs --host and --key (or INDEXNOW_KEY)");
      const ok = await verifyKey(host, key);
      process.stdout.write(ok ? "Key verified.\n" : "Key verification failed.\n");
      return ok ? 0 : 1;
    }
    if (command === "sitemap") {
      const { flags } = parseArgs(argv.slice(1));
      const url = flagString(flags, "url");
      const file = flagString(flags, "file");
      const statePath = flagString(flags, "state") ?? ".indexnow-state.json";
      const entries = url
        ? await fetchSitemapEntries(url)
        : file
          ? await loadSitemapFile(file)
          : (() => {
              throw new Error("sitemap needs --url or --file");
            })();
      const state = await loadState(statePath);
      const { changed, state: next } = diffSitemap(entries, state);
      if (!changed.length) {
        process.stdout.write("No new or changed URLs.\n");
        return 0;
      }
      if (flags["dry-run"]) {
        process.stdout.write(`Dry run: would submit ${changed.length} changed URL(s)\n`);
        return 0;
      }
      const result = await clientFrom(flags).submit(changed.map((e) => e.url));
      await saveState(statePath, next);
      process.stdout.write(
        `Submitted ${result.submitted} changed URL(s), status ${result.status}\n`,
      );
      return 0;
    }
    process.stderr.write(`Unknown command: ${command}\n${HELP}`);
    return 2;
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    return 1;
  }
}
