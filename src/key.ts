import { randomBytes } from "node:crypto";
import { InvalidKeyError, NetworkError } from "./errors.js";

export const KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

export function generateKey(bytes = 16): string {
  if (bytes < 4 || bytes > 64)
    throw new InvalidKeyError("generateKey bytes must be between 4 and 64");
  return randomBytes(bytes).toString("hex");
}

export function isValidKey(key: string): boolean {
  return KEY_PATTERN.test(key);
}

export function assertValidKey(key: string): void {
  if (!isValidKey(key)) {
    throw new InvalidKeyError("Key must be 8-128 alphanumeric, hyphen or underscore characters");
  }
}

export function keyFileName(key: string): string {
  return `${key}.txt`;
}

export function keyFileContent(key: string): string {
  return `${key}\n`;
}

export function keyLocationFor(host: string, key: string): string {
  const normalized = host.replace(/^https?:\/\//, "").replace(/\/$/, "");
  return `https://${normalized}/${key}.txt`;
}

export function keyFileUrl(host: string, key: string): string {
  return keyLocationFor(host, key);
}

export interface VerifyKeyOptions {
  fetchFn?: typeof fetch;
  keyLocation?: string;
}

export async function verifyKey(
  host: string,
  key: string,
  options: VerifyKeyOptions = {},
): Promise<boolean> {
  assertValidKey(key);
  const fetchFn = options.fetchFn ?? fetch;
  const url = options.keyLocation ?? keyFileUrl(host, key);
  let res: Response;
  try {
    res = await fetchFn(url);
  } catch (err) {
    throw new NetworkError(
      `Could not fetch key file: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (!res.ok) return false;
  const text = await res.text();
  return text.trim() === key;
}
