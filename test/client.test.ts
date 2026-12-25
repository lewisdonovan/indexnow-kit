import { describe, expect, it, vi } from "vitest";
import { IndexNowClient, submitUrls } from "../src/client.js";
import {
  BadRequestError,
  ForbiddenError,
  TooManyRequestsError,
  UnprocessableError,
} from "../src/errors.js";
import { resolveEndpoint } from "../src/endpoints.js";

const KEY = "testkey123456";
const ok = (status = 202) => new Response("", { status });
function mockFetch(status: number) {
  return vi.fn(async () => ok(status)) as unknown as typeof fetch;
}

describe("endpoints", () => {
  it("resolves named endpoints and custom URLs", () => {
    expect(resolveEndpoint("bing")).toBe("https://www.bing.com/indexnow");
    expect(resolveEndpoint("https://example.com/hook/")).toBe("https://example.com/hook");
    expect(() => resolveEndpoint("nope")).toThrow(/Unknown/);
  });
});

describe("client", () => {
  it("submits a single URL with the right payload", async () => {
    const fetchFn = vi.fn(async () => ok(202)) as unknown as typeof fetch;
    const result = await new IndexNowClient(KEY, { fetchFn }).submitUrl("https://example.com/a");
    expect(result.submitted).toBe(1);
    const [url, init] = (fetchFn as unknown as { mock: { calls: unknown[][] } }).mock.calls[0] as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://api.indexnow.org/indexnow");
    expect(JSON.parse(init.body as string)).toEqual({
      host: "example.com",
      key: KEY,
      urlList: ["https://example.com/a"],
    });
  });
  it("dedupes and chunks at 10000", async () => {
    const fetchFn = vi.fn(async () => ok(200)) as unknown as typeof fetch;
    const urls = Array.from({ length: 10001 }, (_, i) => `https://example.com/${i}`);
    urls.push(urls[0]);
    const result = await new IndexNowClient(KEY, { fetchFn }).submit(urls);
    expect(result).toMatchObject({ submitted: 10001, batches: 2 });
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });
  it("rejects mixed hosts, bad schemes and empty lists", async () => {
    const client = new IndexNowClient(KEY, { fetchFn: mockFetch(202) });
    await expect(
      client.submit(["https://a.example.com/", "https://b.example.com/"]),
    ).rejects.toThrow(/one host/);
    await expect(client.submit(["ftp://example.com/"])).rejects.toThrow(/http/);
    await expect(client.submit([])).rejects.toThrow(/At least one/);
  });
  it("maps 400/403/422/429 to typed errors", async () => {
    await expect(
      new IndexNowClient(KEY, { fetchFn: mockFetch(400) }).submitUrl("https://example.com/"),
    ).rejects.toBeInstanceOf(BadRequestError);
    await expect(
      new IndexNowClient(KEY, { fetchFn: mockFetch(403) }).submitUrl("https://example.com/"),
    ).rejects.toBeInstanceOf(ForbiddenError);
    await expect(
      new IndexNowClient(KEY, { fetchFn: mockFetch(422) }).submitUrl("https://example.com/"),
    ).rejects.toBeInstanceOf(UnprocessableError);
  });
  it("retries 429 using Retry-After then succeeds", async () => {
    const calls = { n: 0 };
    const fetchFn = (async () => {
      calls.n++;
      return calls.n === 1
        ? new Response("slow", { status: 429, headers: { "Retry-After": "0" } })
        : ok(202);
    }) as typeof fetch;
    const result = await new IndexNowClient(KEY, { fetchFn, sleep: async () => {} }).submitUrl(
      "https://example.com/",
    );
    expect(result.status).toBe(202);
    expect(calls.n).toBe(2);
  });
  it("throws TooManyRequestsError after retries are exhausted", async () => {
    await expect(
      new IndexNowClient(KEY, {
        fetchFn: mockFetch(429),
        maxRetries: 1,
        sleep: async () => {},
      }).submitUrl("https://example.com/"),
    ).rejects.toBeInstanceOf(TooManyRequestsError);
  });
  it("submitUrls helper works", async () => {
    await expect(
      submitUrls(KEY, ["https://example.com/"], { fetchFn: mockFetch(202) }),
    ).resolves.toMatchObject({ submitted: 1 });
  });
});
