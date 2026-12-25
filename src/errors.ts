export class IndexNowError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = new.target.name;
    this.status = status;
  }
}

export class ValidationError extends IndexNowError {}
export class InvalidKeyError extends IndexNowError {}
export class InvalidUrlError extends IndexNowError {}
export class MixedHostsError extends IndexNowError {}

export class BadRequestError extends IndexNowError {
  constructor(body = "") {
    super(`IndexNow rejected the request (400). ${body}`.trim(), 400);
  }
}
export class ForbiddenError extends IndexNowError {
  constructor(body = "") {
    super(`IndexNow key not verified (403). ${body}`.trim(), 403);
  }
}
export class UnprocessableError extends IndexNowError {
  constructor(body = "") {
    super(`IndexNow could not process the request (422). ${body}`.trim(), 422);
  }
}
export class TooManyRequestsError extends IndexNowError {
  readonly retryAfterSeconds?: number;
  constructor(retryAfterSeconds?: number, body = "") {
    super(`IndexNow rate limit hit (429). ${body}`.trim(), 429);
    this.retryAfterSeconds = retryAfterSeconds;
  }
}
export class NetworkError extends IndexNowError {
  constructor(message: string) {
    super(message);
  }
}

export function errorForStatus(status: number, body: string, retryAfter?: string): IndexNowError {
  if (status === 400) return new BadRequestError(body);
  if (status === 403) return new ForbiddenError(body);
  if (status === 422) return new UnprocessableError(body);
  if (status === 429) {
    const secs = retryAfter ? Number(retryAfter) : undefined;
    return new TooManyRequestsError(Number.isFinite(secs) ? secs : undefined, body);
  }
  return new IndexNowError(`IndexNow request failed with status ${status}. ${body}`.trim(), status);
}
