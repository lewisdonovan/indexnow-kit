// src/action.ts
import { appendFileSync } from "fs";
import { readFile as readFile2 } from "fs/promises";

// src/endpoints.ts
var ENDPOINTS = {
  indexnow: "https://api.indexnow.org/indexnow",
  bing: "https://www.bing.com/indexnow",
  yandex: "https://yandex.com/indexnow",
  seznam: "https://search.seznam.cz/indexnow",
  naver: "https://webmaster.naver.com/indexnow"
};
function resolveEndpoint(value) {
  if (value in ENDPOINTS) return ENDPOINTS[value];
  if (/^https?:\/\//.test(value)) return value.replace(/\/$/, "");
  throw new Error(`Unknown IndexNow endpoint: ${value}`);
}

// src/key.ts
import { randomBytes } from "crypto";

// src/errors.ts
var IndexNowError = class extends Error {
  status;
  constructor(message, status) {
    super(message);
    this.name = new.target.name;
    this.status = status;
  }
};
var ValidationError = class extends IndexNowError {
};
var InvalidKeyError = class extends IndexNowError {
};
var InvalidUrlError = class extends IndexNowError {
};
var MixedHostsError = class extends IndexNowError {
};
var BadRequestError = class extends IndexNowError {
  constructor(body = "") {
    super(`IndexNow rejected the request (400). ${body}`.trim(), 400);
  }
};
var ForbiddenError = class extends IndexNowError {
  constructor(body = "") {
    super(`IndexNow key not verified (403). ${body}`.trim(), 403);
  }
};
var UnprocessableError = class extends IndexNowError {
  constructor(body = "") {
    super(`IndexNow could not process the request (422). ${body}`.trim(), 422);
  }
};
var TooManyRequestsError = class extends IndexNowError {
  retryAfterSeconds;
  constructor(retryAfterSeconds, body = "") {
    super(`IndexNow rate limit hit (429). ${body}`.trim(), 429);
    this.retryAfterSeconds = retryAfterSeconds;
  }
};
var NetworkError = class extends IndexNowError {
  constructor(message) {
    super(message);
  }
};
function errorForStatus(status, body, retryAfter) {
  if (status === 400) return new BadRequestError(body);
  if (status === 403) return new ForbiddenError(body);
  if (status === 422) return new UnprocessableError(body);
  if (status === 429) {
    const secs = retryAfter ? Number(retryAfter) : void 0;
    return new TooManyRequestsError(Number.isFinite(secs) ? secs : void 0, body);
  }
  return new IndexNowError(`IndexNow request failed with status ${status}. ${body}`.trim(), status);
}

// src/key.ts
var KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;
function isValidKey(key) {
  return KEY_PATTERN.test(key);
}
function assertValidKey(key) {
  if (!isValidKey(key)) {
    throw new InvalidKeyError("Key must be 8-128 alphanumeric, hyphen or underscore characters");
  }
}

// src/validate.ts
var MAX_URLS_PER_REQUEST = 1e4;
function parseUrl(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new InvalidUrlError(`Invalid URL: ${value}`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new InvalidUrlError(`URL must use http or https: ${value}`);
  }
  return url;
}
function validateUrls(urls) {
  if (!urls.length) throw new ValidationError("At least one URL is required");
  const seen = /* @__PURE__ */ new Set();
  const unique = [];
  for (const raw of urls) {
    const url = parseUrl(raw.trim());
    if (!seen.has(url.href)) {
      seen.add(url.href);
      unique.push(url.href);
    }
  }
  const hosts = new Set(unique.map((u) => new URL(u).hostname));
  if (hosts.size > 1) {
    throw new MixedHostsError(`All URLs must share one host, got: ${[...hosts].join(", ")}`);
  }
  return unique;
}
function chunkUrls(urls, size = MAX_URLS_PER_REQUEST) {
  if (size < 1) throw new ValidationError("Chunk size must be at least 1");
  const chunks = [];
  for (let i = 0; i < urls.length; i += size) chunks.push(urls.slice(i, i + size));
  return chunks;
}

// src/client.ts
var defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));
var IndexNowClient = class {
  key;
  endpoint;
  keyLocation;
  fetchFn;
  maxRetries;
  baseDelayMs;
  sleep;
  constructor(key, options = {}) {
    assertValidKey(key);
    this.key = key;
    this.endpoint = resolveEndpoint(options.endpoint ?? "indexnow");
    this.keyLocation = options.keyLocation;
    this.fetchFn = options.fetchFn ?? fetch;
    this.maxRetries = options.maxRetries ?? 3;
    this.baseDelayMs = options.baseDelayMs ?? 500;
    this.sleep = options.sleep ?? defaultSleep;
  }
  async submit(urls) {
    const unique = validateUrls(urls);
    const chunks = chunkUrls(unique);
    const responses = [];
    for (let i = 0; i < chunks.length; i++) {
      const status = await this.submitBatch(chunks[i]);
      responses.push({ status, batch: i });
    }
    return {
      status: responses[0]?.status ?? 202,
      submitted: unique.length,
      batches: chunks.length,
      responses
    };
  }
  async submitUrl(url) {
    return this.submit([url]);
  }
  async submitBatch(urlList) {
    const host = new URL(urlList[0]).hostname;
    const payload = { host, key: this.key, urlList };
    if (this.keyLocation) payload.keyLocation = this.keyLocation;
    let attempt = 0;
    for (; ; ) {
      let res;
      try {
        res = await this.fetchFn(this.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify(payload)
        });
      } catch (err2) {
        if (attempt < this.maxRetries) {
          attempt++;
          await this.sleep(this.baseDelayMs * 2 ** (attempt - 1));
          continue;
        }
        throw new NetworkError(
          `IndexNow request failed: ${err2 instanceof Error ? err2.message : String(err2)}`
        );
      }
      if (res.status === 200 || res.status === 202) return res.status;
      const body = await res.text().catch(() => "");
      const err = errorForStatus(res.status, body, res.headers.get("retry-after") ?? void 0);
      const retryable = err instanceof TooManyRequestsError || err instanceof IndexNowError && (err.status ?? 0) >= 500;
      if (retryable && attempt < this.maxRetries) {
        attempt++;
        const delay = err instanceof TooManyRequestsError && err.retryAfterSeconds !== void 0 ? err.retryAfterSeconds * 1e3 : this.baseDelayMs * 2 ** (attempt - 1);
        await this.sleep(delay);
        continue;
      }
      throw err;
    }
  }
};

// src/sitemap.ts
import { readFile, writeFile, mkdir } from "fs/promises";
import { dirname } from "path";
function decodeXml(text) {
  return text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}
function extractTag(block, tag) {
  const match = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return match ? decodeXml(match[1].trim()) : void 0;
}
function parseSitemap(xml) {
  if (/<sitemapindex\b/i.test(xml)) {
    const sitemaps = [...xml.matchAll(/<sitemap\b[^>]*>([\s\S]*?)<\/sitemap>/gi)].map((m) => extractTag(m[1], "loc")).filter((v) => Boolean(v));
    if (!sitemaps.length) throw new ValidationError("Sitemap index has no <sitemap><loc> entries");
    return { type: "index", sitemaps };
  }
  if (!/<urlset\b/i.test(xml)) throw new ValidationError("Not a sitemap XML document");
  const entries = [];
  for (const m of xml.matchAll(/<url\b[^>]*>([\s\S]*?)<\/url>/gi)) {
    const url = extractTag(m[1], "loc");
    if (url) entries.push({ url, lastmod: extractTag(m[1], "lastmod") });
  }
  if (!entries.length) throw new ValidationError("Sitemap has no <url><loc> entries");
  return { type: "urlset", entries };
}
async function fetchSitemapEntries(source, options = {}) {
  const fetchFn = options.fetchFn ?? fetch;
  const seen = /* @__PURE__ */ new Set();
  async function walk(url, depth) {
    if (seen.has(url)) return [];
    seen.add(url);
    if (depth > (options.maxDepth ?? 5))
      throw new ValidationError(`Sitemap nesting too deep at ${url}`);
    let res;
    try {
      res = await fetchFn(url);
    } catch (err) {
      throw new NetworkError(
        `Could not fetch sitemap ${url}: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    if (!res.ok) throw new NetworkError(`Sitemap ${url} returned ${res.status}`);
    const parsed = parseSitemap(await res.text());
    if (parsed.type === "index") {
      const all = [];
      for (const child of parsed.sitemaps) all.push(...await walk(child, depth + 1));
      return all;
    }
    return parsed.entries;
  }
  return walk(source, 0);
}
async function loadSitemapFile(path, options = {}) {
  const xml = await readFile(path, "utf8");
  const parsed = parseSitemap(xml);
  if (parsed.type === "index") {
    const all = [];
    for (const child of parsed.sitemaps) {
      all.push(...await fetchSitemapEntries(child, options));
    }
    return all;
  }
  return parsed.entries;
}
function emptyState() {
  return { version: 1, urls: {} };
}
async function loadState(path) {
  try {
    const parsed = JSON.parse(await readFile(path, "utf8"));
    if (parsed.version !== 1 || typeof parsed.urls !== "object" || parsed.urls === null)
      return emptyState();
    return parsed;
  } catch {
    return emptyState();
  }
}
async function saveState(path, state) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(state, null, 2)}
`, "utf8");
}
function diffSitemap(entries, state) {
  const changed = [];
  const next = { version: 1, urls: { ...state.urls } };
  for (const entry of entries) {
    const previous = state.urls[entry.url];
    if (previous !== entry.lastmod) changed.push(entry);
    next.urls[entry.url] = entry.lastmod;
  }
  for (const url of Object.keys(next.urls)) {
    if (!entries.some((e) => e.url === url)) delete next.urls[url];
  }
  return { changed, state: next };
}

// src/action.ts
function input(name) {
  return process.env[`INPUT_${name.replace(/-/g, "_").toUpperCase()}`]?.trim() ?? "";
}
function setOutput(name, value) {
  const file = process.env.GITHUB_OUTPUT;
  if (file) {
    appendFileSync(file, `${name}<<EOF
${value}
EOF
`);
  } else {
    process.stdout.write(`::set-output name=${name}::${value}
`);
  }
}
async function main() {
  const key = input("key") || process.env.INDEXNOW_KEY;
  if (!key) throw new Error("Missing required input: key");
  const dryRun = input("dry-run") === "true";
  const endpoint = input("endpoint") || void 0;
  const client = new IndexNowClient(key, { endpoint });
  let urls = [];
  const inline = input("urls");
  if (inline)
    urls.push(
      ...inline.split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    );
  const urlFile = input("url-file");
  if (urlFile)
    urls.push(
      ...(await readFile2(urlFile, "utf8")).split(/\r?\n/).map((l) => l.trim()).filter(Boolean)
    );
  const sitemap = input("sitemap");
  const sitemapFile = input("sitemap-file");
  let pendingState;
  if (sitemap || sitemapFile) {
    const entries = sitemap ? await fetchSitemapEntries(sitemap) : await loadSitemapFile(sitemapFile);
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
    process.stdout.write(`indexnow-kit: dry run, would submit ${urls.length} URL(s)
`);
    setOutput("submitted-count", String(urls.length));
    return;
  }
  const result = await client.submit(urls);
  if (pendingState) await saveState(pendingState.path, pendingState.state);
  process.stdout.write(
    `indexnow-kit: submitted ${result.submitted} URL(s), status ${result.status}
`
  );
  setOutput("submitted-count", String(result.submitted));
  setOutput("status", String(result.status));
}
main().catch((err) => {
  process.stderr.write(`::error::${err instanceof Error ? err.message : String(err)}
`);
  process.exit(1);
});
//# sourceMappingURL=index.js.map