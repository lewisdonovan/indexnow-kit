import { resolveEndpoint } from "./endpoints.js";
import { assertValidKey } from "./key.js";
import { errorForStatus, IndexNowError, NetworkError, TooManyRequestsError } from "./errors.js";
import { chunkUrls, validateUrls } from "./validate.js";

export interface SubmitOptions {
  endpoint?: string;
  keyLocation?: string;
  fetchFn?: typeof fetch;
  maxRetries?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
}

export interface SubmitResult {
  status: number;
  submitted: number;
  batches: number;
  responses: Array<{ status: number; batch: number }>;
}

const defaultSleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

export class IndexNowClient {
  private readonly key: string;
  private readonly endpoint: string;
  private readonly keyLocation?: string;
  private readonly fetchFn: typeof fetch;
  private readonly maxRetries: number;
  private readonly baseDelayMs: number;
  private readonly sleep: (ms: number) => Promise<void>;

  constructor(key: string, options: SubmitOptions = {}) {
    assertValidKey(key);
    this.key = key;
    this.endpoint = resolveEndpoint(options.endpoint ?? "indexnow");
    this.keyLocation = options.keyLocation;
    this.fetchFn = options.fetchFn ?? fetch;
    this.maxRetries = options.maxRetries ?? 3;
    this.baseDelayMs = options.baseDelayMs ?? 500;
    this.sleep = options.sleep ?? defaultSleep;
  }

  async submit(urls: string[]): Promise<SubmitResult> {
    const unique = validateUrls(urls);
    const chunks = chunkUrls(unique);
    const responses: SubmitResult["responses"] = [];
    for (let i = 0; i < chunks.length; i++) {
      const status = await this.submitBatch(chunks[i]);
      responses.push({ status, batch: i });
    }
    return {
      status: responses[0]?.status ?? 202,
      submitted: unique.length,
      batches: chunks.length,
      responses,
    };
  }

  async submitUrl(url: string): Promise<SubmitResult> {
    return this.submit([url]);
  }

  private async submitBatch(urlList: string[]): Promise<number> {
    const host = new URL(urlList[0]).hostname;
    const payload: Record<string, unknown> = { host, key: this.key, urlList };
    if (this.keyLocation) payload.keyLocation = this.keyLocation;
    let attempt = 0;
    for (;;) {
      let res: Response;
      try {
        res = await this.fetchFn(this.endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json; charset=utf-8" },
          body: JSON.stringify(payload),
        });
      } catch (err) {
        if (attempt < this.maxRetries) {
          attempt++;
          await this.sleep(this.baseDelayMs * 2 ** (attempt - 1));
          continue;
        }
        throw new NetworkError(
          `IndexNow request failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      if (res.status === 200 || res.status === 202) return res.status;
      const body = await res.text().catch(() => "");
      const err = errorForStatus(res.status, body, res.headers.get("retry-after") ?? undefined);
      const retryable =
        err instanceof TooManyRequestsError ||
        (err instanceof IndexNowError && (err.status ?? 0) >= 500);
      if (retryable && attempt < this.maxRetries) {
        attempt++;
        const delay =
          err instanceof TooManyRequestsError && err.retryAfterSeconds !== undefined
            ? err.retryAfterSeconds * 1000
            : this.baseDelayMs * 2 ** (attempt - 1);
        await this.sleep(delay);
        continue;
      }
      throw err;
    }
  }
}

export async function submitUrls(
  key: string,
  urls: string[],
  options: SubmitOptions = {},
): Promise<SubmitResult> {
  return new IndexNowClient(key, options).submit(urls);
}
