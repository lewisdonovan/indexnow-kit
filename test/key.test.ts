import { describe, expect, it, vi } from "vitest";
import { generateKey, isValidKey, keyLocationFor, verifyKey } from "../src/key.js";

describe("key", () => {
  it("generates valid 32-char hex keys", () => {
    const key = generateKey();
    expect(key).toMatch(/^[a-f0-9]{32}$/);
    expect(isValidKey(key)).toBe(true);
  });
  it("rejects invalid keys", () => {
    expect(isValidKey("short")).toBe(false);
    expect(isValidKey("has spaces in it")).toBe(false);
    expect(isValidKey("a".repeat(129))).toBe(false);
  });
  it("builds key location", () => {
    expect(keyLocationFor("example.com/", "abc12345")).toBe("https://example.com/abc12345.txt");
  });
  it("verifies via injected fetch", async () => {
    const fetchFn = vi.fn(async () => new Response("testkey123\n", { status: 200 }));
    await expect(
      verifyKey("example.com", "testkey123", { fetchFn: fetchFn as typeof fetch }),
    ).resolves.toBe(true);
    expect(fetchFn).toHaveBeenCalledWith("https://example.com/testkey123.txt");
  });
  it("returns false on mismatch and non-200", async () => {
    await expect(
      verifyKey("example.com", "testkey123", {
        fetchFn: (async () => new Response("nope", { status: 200 })) as typeof fetch,
      }),
    ).resolves.toBe(false);
    await expect(
      verifyKey("example.com", "testkey123", {
        fetchFn: (async () => new Response("", { status: 404 })) as typeof fetch,
      }),
    ).resolves.toBe(false);
  });
});
