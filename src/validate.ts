import { InvalidUrlError, MixedHostsError, ValidationError } from "./errors.js";

export const MAX_URLS_PER_REQUEST = 10000;

export function parseUrl(value: string): URL {
  let url: URL;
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

export function validateUrls(urls: string[]): string[] {
  if (!urls.length) throw new ValidationError("At least one URL is required");
  const seen = new Set<string>();
  const unique: string[] = [];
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

export function chunkUrls(urls: string[], size = MAX_URLS_PER_REQUEST): string[][] {
  if (size < 1) throw new ValidationError("Chunk size must be at least 1");
  const chunks: string[][] = [];
  for (let i = 0; i < urls.length; i += size) chunks.push(urls.slice(i, i + size));
  return chunks;
}

export function hostOf(urls: string[]): string {
  const [first] = validateUrls(urls);
  return new URL(first).hostname;
}
