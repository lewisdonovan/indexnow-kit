import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { NetworkError, ValidationError } from "./errors.js";

export interface SitemapEntry {
  url: string;
  lastmod?: string;
}

export interface SitemapState {
  version: 1;
  urls: Record<string, string | undefined>;
}

export function decodeXml(text: string): string {
  return text
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractTag(block: string, tag: string): string | undefined {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? decodeXml(match[1].trim()) : undefined;
}

export function parseSitemap(
  xml: string,
): { type: "urlset"; entries: SitemapEntry[] } | { type: "index"; sitemaps: string[] } {
  if (/<sitemapindex\b/i.test(xml)) {
    const sitemaps = [...xml.matchAll(/<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi)]
      .map((m) => extractTag(m[1], "loc"))
      .filter((v): v is string => Boolean(v));
    if (!sitemaps.length) throw new ValidationError("Sitemap index has no <sitemap><loc> entries");
    return { type: "index", sitemaps };
  }
  if (!/<urlset\b/i.test(xml)) throw new ValidationError("Not a sitemap XML document");
  const entries: SitemapEntry[] = [];
  for (const m of xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
    const url = extractTag(m[1], "loc");
    if (url) entries.push({ url, lastmod: extractTag(m[1], "lastmod") });
  }
  if (!entries.length) throw new ValidationError("Sitemap has no <url><loc> entries");
  return { type: "urlset", entries };
}

export async function fetchSitemapEntries(
  source: string,
  options: { fetchFn?: typeof fetch; maxDepth?: number } = {},
): Promise<SitemapEntry[]> {
  const fetchFn = options.fetchFn ?? fetch;
  const seen = new Set<string>();
  async function walk(url: string, depth: number): Promise<SitemapEntry[]> {
    if (seen.has(url)) return [];
    seen.add(url);
    if (depth > (options.maxDepth ?? 5))
      throw new ValidationError(`Sitemap nesting too deep at ${url}`);
    let res: Response;
    try {
      res = await fetchFn(url);
    } catch (err) {
      throw new NetworkError(
        `Could not fetch sitemap ${url}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
    if (!res.ok) throw new NetworkError(`Sitemap ${url} returned ${res.status}`);
    const parsed = parseSitemap(await res.text());
    if (parsed.type === "index") {
      const all: SitemapEntry[] = [];
      for (const child of parsed.sitemaps) all.push(...(await walk(child, depth + 1)));
      return all;
    }
    return parsed.entries;
  }
  return walk(source, 0);
}

export async function loadSitemapFile(
  path: string,
  options: { fetchFn?: typeof fetch; maxDepth?: number } = {},
): Promise<SitemapEntry[]> {
  const xml = await readFile(path, "utf8");
  const parsed = parseSitemap(xml);
  if (parsed.type === "index") {
    // Local index: children are URLs; fetch all of them over HTTP.
    const all: SitemapEntry[] = [];
    for (const child of parsed.sitemaps) {
      all.push(...(await fetchSitemapEntries(child, options)));
    }
    return all;
  }
  return parsed.entries;
}

export function emptyState(): SitemapState {
  return { version: 1, urls: {} };
}

export async function loadState(path: string): Promise<SitemapState> {
  try {
    const parsed = JSON.parse(await readFile(path, "utf8")) as SitemapState;
    if (parsed.version !== 1 || typeof parsed.urls !== "object" || parsed.urls === null)
      return emptyState();
    return parsed;
  } catch {
    return emptyState();
  }
}

export async function saveState(path: string, state: SitemapState): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}

export function diffSitemap(
  entries: SitemapEntry[],
  state: SitemapState,
): { changed: SitemapEntry[]; state: SitemapState } {
  const changed: SitemapEntry[] = [];
  const next: SitemapState = { version: 1, urls: { ...state.urls } };
  for (const entry of entries) {
    const previous = state.urls[entry.url];
    if (previous !== entry.lastmod) changed.push(entry);
    next.urls[entry.url] = entry.lastmod;
  }
  // Drop URLs no longer in the sitemap.
  for (const url of Object.keys(next.urls)) {
    if (!entries.some((e) => e.url === url)) delete next.urls[url];
  }
  return { changed, state: next };
}
