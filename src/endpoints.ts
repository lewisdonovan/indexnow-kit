export const ENDPOINTS = {
  indexnow: "https://api.indexnow.org/indexnow",
  bing: "https://www.bing.com/indexnow",
  yandex: "https://yandex.com/indexnow",
  seznam: "https://search.seznam.cz/indexnow",
  naver: "https://webmaster.naver.com/indexnow",
} as const;

export type EndpointName = keyof typeof ENDPOINTS;

export function resolveEndpoint(value: string): string {
  if (value in ENDPOINTS) return ENDPOINTS[value as EndpointName];
  if (/^https?:\/\//.test(value)) return value.replace(/\/$/, "");
  throw new Error(`Unknown IndexNow endpoint: ${value}`);
}
