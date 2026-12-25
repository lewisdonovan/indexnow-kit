import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { diffSitemap, emptyState, loadState, parseSitemap, saveState } from "../src/sitemap.js";
import { readFileSync } from "node:fs";

describe("sitemap", () => {
  it("parses a urlset and decodes entities", () => {
    const xml = readFileSync(new URL("./fixtures/sitemap.xml", import.meta.url), "utf8");
    expect(parseSitemap(xml)).toEqual({
      type: "urlset",
      entries: [
        { url: "https://example.com/", lastmod: "2026-12-01" },
        { url: "https://example.com/a?x=1&y=2", lastmod: "2026-12-02" },
      ],
    });
  });
  it("parses an index", () => {
    const xml = readFileSync(new URL("./fixtures/index.xml", import.meta.url), "utf8");
    expect(parseSitemap(xml)).toEqual({
      type: "index",
      sitemaps: ["https://example.com/sitemap-1.xml", "https://example.com/sitemap-2.xml"],
    });
  });
  it("rejects non-sitemaps", () => {
    expect(() => parseSitemap("<html/>")).toThrow(/Not a sitemap/);
  });
  it("diffs new and changed entries and drops removed ones", () => {
    const state = emptyState();
    state.urls["https://example.com/"] = "2026-11-01";
    state.urls["https://example.com/old"] = "2026-11-01";
    const { changed, state: next } = diffSitemap(
      [
        { url: "https://example.com/", lastmod: "2026-12-01" },
        { url: "https://example.com/new", lastmod: "2026-12-02" },
      ],
      state,
    );
    expect(changed.map((e) => e.url)).toEqual(["https://example.com/", "https://example.com/new"]);
    expect(next.urls).not.toHaveProperty("https://example.com/old");
    expect(
      diffSitemap([{ url: "https://example.com/", lastmod: "2026-12-01" }], {
        version: 1,
        urls: { "https://example.com/": "2026-12-01" },
      }).changed,
    ).toEqual([]);
  });
  it("round-trips state on disk and tolerates missing files", async () => {
    const dir = await mkdtemp(join(tmpdir(), "indexnow-"));
    const path = join(dir, "state.json");
    await expect(loadState(path)).resolves.toEqual({ version: 1, urls: {} });
    const state = { version: 1 as const, urls: { "https://example.com/": "2026-12-01" } };
    await saveState(path, state);
    await expect(loadState(path)).resolves.toEqual(state);
    expect(JSON.parse(await readFile(path, "utf8"))).toEqual(state);
  });
  it("fetchSitemapEntries walks indexes with injected fetch", async () => {
    const fetchFn = vi.fn(
      async (url: string) =>
        new Response(
          /sitemap-\d\.xml$/.test(url)
            ? readFileSync(new URL("./fixtures/sitemap.xml", import.meta.url), "utf8")
            : readFileSync(new URL("./fixtures/index.xml", import.meta.url), "utf8"),
          { status: 200 },
        ),
    ) as unknown as typeof fetch;
    const { fetchSitemapEntries, loadSitemapFile } = await import("../src/sitemap.js");
    const entries = await fetchSitemapEntries("https://example.com/sitemap.xml", { fetchFn });
    expect(entries).toHaveLength(4);
    const local = await loadSitemapFile(new URL("./fixtures/index.xml", import.meta.url).pathname, {
      fetchFn,
    });
    expect(local).toHaveLength(4);
  });
});
