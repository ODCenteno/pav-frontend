/**
 * Shared Strapi HTTP client.
 *
 * URL building, the cached GET helpers, the in-memory request cache with
 * in-flight dedup, `CmsError`, the locale mapping and the `safe` wrapper.
 * Every `get*` fetcher in `src/lib/cms.ts` and `src/lib/cms/*` composes
 * these primitives; nothing here knows about a specific content type.
 *
 * Env vars (set in .env):
 *   STRAPI_URL   - default http://localhost:1337
 *   STRAPI_TOKEN - read-only API token (Settings → API Tokens)
 *
 * Failure policy in a strict production build (see `./mode.ts`):
 *
 * - Broken CMS, fails the build: network errors, timeouts, 5xx, 401/403,
 *   other 4xx, and any failure of a *required* request. Network errors,
 *   timeouts and 502/503/504 are retried first (`CMS_RETRY_DELAYS_MS`).
 * - Missing content, warns and uses the local fallback: an *optional* request
 *   answered 404, or 200 with a non-JSON body. Strapi's proxy serves its
 *   admin HTML with 200 for a single type or locale that does not exist
 *   (EN `good-practices-page` today), and that response looks the same as a
 *   misrouted proxy. So the decision comes from the request, never from the
 *   body: collections (`strapiGet`) are required unless the caller passes
 *   `{ optional: true }`; single types (`strapiGetOne`) are optional.
 *
 * Error messages name the endpoint, locale and status only. They never
 * include headers, the token or response bodies.
 */

import type { StrapiItem } from '../../utils/strapiTransformer';
import { isStrictCmsBuild } from './mode';

export const STRAPI_URL = import.meta.env.STRAPI_URL || 'http://localhost:1337';
const STRAPI_TOKEN = import.meta.env.STRAPI_TOKEN || '';

/** Waits before each retry of a transient failure (strict builds only). */
export const CMS_RETRY_DELAYS_MS: readonly number[] = [500, 1500];
/** Per-attempt timeout in strict builds. */
export const CMS_REQUEST_TIMEOUT_MS = 30_000;
const TRANSIENT_STATUSES = new Set([502, 503, 504]);

/**
 * Map Astro's locale code to Strapi's locale code.
 * Astro uses short codes ("es", "en"); Strapi uses full codes ("es-MX", "en").
 */
const ASTRO_TO_STRAPI_LOCALE: Record<string, string> = {
  es: 'es-MX',
  en: 'en',
};
export function toStrapiLocale(locale: string): string {
  return ASTRO_TO_STRAPI_LOCALE[locale] || locale;
}

// Cache TTL: 60 seconds - balances freshness with performance
const CACHE_TTL_MS = 60_000;

// In-memory request cache to prevent duplicate API calls within the same
// request lifecycle (Astro renders pages on each request, so this helps
// prevent redundant calls when multiple components fetch the same data).
type CacheEntry<T> = { data: T; expiresAt: number };
const requestCache = new Map<string, CacheEntry<unknown>>();

/**
 * Get cached data or fetch fresh if cache miss/expired.
 * Deduplicates concurrent requests using in-flight promise tracking.
 */
const inFlightRequests = new Map<string, Promise<unknown>>();

export async function cachedFetch<T>(
  cacheKey: string,
  fetcher: () => Promise<T>,
): Promise<T> {
  const now = Date.now();
  const cached = requestCache.get(cacheKey) as CacheEntry<T> | undefined;

  if (cached && cached.expiresAt > now) {
    return cached.data;
  }

  // Deduplicate concurrent requests for the same key
  const inFlight = inFlightRequests.get(cacheKey) as Promise<T> | undefined;
  if (inFlight) {
    return inFlight;
  }

  const promise = fetcher()
    .then((data) => {
      requestCache.set(cacheKey, { data, expiresAt: now + CACHE_TTL_MS });
      return data;
    })
    .finally(() => {
      inFlightRequests.delete(cacheKey);
    });

  inFlightRequests.set(cacheKey, promise);
  return promise;
}

/**
 * Clear all cached CMS data. Useful for cache invalidation scenarios.
 */
export function clearCmsCache(): void {
  requestCache.clear();
}

export interface StrapiList<T> {
  data: StrapiItem<T>[];
  meta?: {
    pagination?: {
      page: number;
      pageSize: number;
      pageCount: number;
      total: number;
    };
  };
}

interface StrapiSingle<T> {
  data: StrapiItem<T> | null;
}

interface StrapiError {
  status: number;
  statusText: string;
  body: string;
}

type Params = Record<string, string | number | undefined>;

export interface CmsRequestOptions {
  /** Missing content (404, or 200 with a non-JSON body) only warns. */
  optional?: boolean;
}

export class CmsError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
    this.name = 'CmsError';
  }
}

/** Content that does not exist (yet): callers fall back and the build continues. */
export class CmsMissingContentError extends CmsError {
  constructor(message: string, status: number) {
    super(message, status);
    this.name = 'CmsMissingContentError';
  }
}

export function buildUrl(path: string, params?: Params): string {
  const url = new URL(`${STRAPI_URL}/api${path}`);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v === undefined || v === null) continue;
      url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

/**
 * Normalize params to a stable string for cache key generation.
 */
function paramsToKey(params?: Params): string {
  if (!params) return '';
  return Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
}

function authHeaders(): Record<string, string> {
  return {
    Authorization: STRAPI_TOKEN ? `Bearer ${STRAPI_TOKEN}` : '',
    'Content-Type': 'application/json',
  };
}

/** "GET /listings (locale=es-MX, slug=x) on admin.example.com": no query noise, no secrets. */
function describeRequest(path: string, params?: Params): string {
  const details = [
    params?.locale !== undefined ? `locale=${params.locale}` : '',
    params?.['filters[slug][$eq]'] !== undefined ? `slug=${params['filters[slug][$eq]']}` : '',
  ].filter(Boolean);
  let host = '';
  try {
    host = new URL(STRAPI_URL).host;
  } catch {
    host = 'the configured STRAPI_URL';
  }
  return `GET ${path}${details.length ? ` (${details.join(', ')})` : ''} on ${host}`;
}

const attemptsLabel = (n: number) => `${n} attempt${n === 1 ? '' : 's'}`;

function networkReason(error: unknown): string {
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) {
    return `timed out after ${CMS_REQUEST_TIMEOUT_MS / 1000}s`;
  }
  const code = (error as { cause?: { code?: string } })?.cause?.code;
  const message = error instanceof Error ? error.message : String(error);
  return code ? `${message} [${code}]` : message;
}

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/** Strict builds: fetch with a timeout, retrying network errors and 502/503/504. */
async function fetchWithRetry(path: string, params?: Params): Promise<{ res: Response; attempts: number }> {
  const url = buildUrl(path, params);
  for (let attempt = 1; ; attempt += 1) {
    const isLast = attempt > CMS_RETRY_DELAYS_MS.length;
    let res: Response;
    try {
      res = await fetch(url, { headers: authHeaders(), signal: AbortSignal.timeout(CMS_REQUEST_TIMEOUT_MS) });
    } catch (error) {
      if (!isLast) {
        await wait(CMS_RETRY_DELAYS_MS[attempt - 1]);
        continue;
      }
      throw new CmsError(
        `${describeRequest(path, params)} failed: network error (${networkReason(error)}) after ${attemptsLabel(attempt)}`,
        0,
      );
    }
    if (TRANSIENT_STATUSES.has(res.status) && !isLast) {
      await wait(CMS_RETRY_DELAYS_MS[attempt - 1]);
      continue;
    }
    return { res, attempts: attempt };
  }
}

/** Strict builds: classify the response as data, missing content or a broken CMS. */
async function readJsonStrict(path: string, params: Params | undefined, optional: boolean): Promise<unknown> {
  const { res, attempts } = await fetchWithRetry(path, params);
  const request = describeRequest(path, params);

  if (res.status === 404) {
    if (optional) throw new CmsMissingContentError(`${request}: not found (404)`, 404);
    throw new CmsError(`${request} failed: HTTP 404 Not Found for a required content type`, 404);
  }
  if (!res.ok) {
    const status = `${res.status}${res.statusText ? ` ${res.statusText}` : ''}`;
    throw new CmsError(`${request} failed: HTTP ${status} after ${attemptsLabel(attempts)}`, res.status);
  }

  const body = await res.text();
  try {
    return JSON.parse(body);
  } catch {
    if (optional) {
      throw new CmsMissingContentError(
        `${request}: answered a non-JSON page (Strapi serves its admin HTML for a single type or locale that does not exist)`,
        res.status,
      );
    }
    throw new CmsError(
      `${request} failed: answered a non-JSON response (HTTP ${res.status}) instead of API data`,
      res.status,
    );
  }
}

export async function strapiGet<T>(
  path: string,
  params?: Params,
  options: CmsRequestOptions = {},
): Promise<StrapiList<T>> {
  const cacheKey = `GET:${path}?${paramsToKey(params)}`;
  return cachedFetch(cacheKey, async () => {
    if (isStrictCmsBuild()) {
      return (await readJsonStrict(path, params, options.optional ?? false)) as StrapiList<T>;
    }
    const url = buildUrl(path, params);
    const res = await fetch(url, { headers: authHeaders() });
    if (!res.ok) {
      const body = await res.text();
      const err: StrapiError = { status: res.status, statusText: res.statusText, body };
      throw new CmsError(
        `Strapi GET ${path} failed: ${err.status} ${err.statusText} ${err.body}`,
        err.status
      );
    }
    return (await res.json()) as StrapiList<T>;
  });
}

/** Strapi's default REST `maxLimit`: a larger pageSize is silently capped. */
export const STRAPI_PAGE_SIZE = 100;

/**
 * Every item of a collection, page by page. A single `pageSize=100` request
 * silently truncates a collection that outgrows it (Strapi caps pageSize at
 * its `maxLimit`), so list fetchers walk `meta.pagination.pageCount`.
 * Pages are requested one after another to stay gentle on the CMS; each one
 * goes through `strapiGet`, so strict-build failures still surface.
 */
export async function strapiGetAll<T>(
  path: string,
  params: Params = {},
  options: CmsRequestOptions = {},
): Promise<StrapiItem<T>[]> {
  const pageParams = (page: number): Params => ({
    ...params,
    'pagination[page]': String(page),
    'pagination[pageSize]': String(STRAPI_PAGE_SIZE),
  });
  const first = await strapiGet<T>(path, pageParams(1), options);
  const items = [...first.data];
  const pageCount = first.meta?.pagination?.pageCount ?? 1;
  for (let page = 2; page <= pageCount; page++) {
    const next = await strapiGet<T>(path, pageParams(page), options);
    items.push(...next.data);
  }
  return items;
}

export async function strapiGetOne<T>(
  path: string,
  params?: Params,
  options: CmsRequestOptions = { optional: true },
): Promise<StrapiItem<T> | null> {
  const cacheKey = `GETONE:${path}?${paramsToKey(params)}`;
  return cachedFetch(cacheKey, async () => {
    let json: StrapiSingle<T> | StrapiList<T>;
    if (isStrictCmsBuild()) {
      json = (await readJsonStrict(path, params, options.optional ?? true)) as StrapiSingle<T> | StrapiList<T>;
    } else {
      const url = buildUrl(path, params);
      const res = await fetch(url, { headers: authHeaders() });
      if (res.status === 404) {
        return null;
      }
      if (!res.ok) {
        const body = await res.text();
        throw new CmsError(
          `Strapi GET ${path} failed: ${res.status} ${res.statusText} ${body}`,
          res.status
        );
      }
      json = (await res.json()) as StrapiSingle<T> | StrapiList<T>;
    }
    // Handle both list and single responses. `data: null` or empty `[]` → return null.
    const data = (json as StrapiSingle<T>).data ?? (json as StrapiList<T>).data;
    if (data == null) return null;
    if (Array.isArray(data)) return data.length > 0 ? data[0] : null;
    return data;
  });
}

/**
 * In a strict build, rethrows anything except missing content. Use in every
 * `catch` that would otherwise turn a broken CMS into a silent fallback.
 */
export function rethrowIfFatal(error: unknown): void {
  if (isStrictCmsBuild() && !(error instanceof CmsMissingContentError)) throw error;
}

// ---------- generic safe wrapper ----------
//
// Each `get*` function returns the typed view model, or null when content is
// missing. Outside strict builds, a broken CMS also returns null (the dev
// fallback); in strict builds it fails the build.

export async function safe<T>(fn: () => Promise<T>): Promise<T | null> {
  try {
    return await fn();
  } catch (e) {
    rethrowIfFatal(e);
    if (e instanceof CmsMissingContentError) {
      console.warn(`[cms] ${e.message}; using the local fallback`);
    } else if (e instanceof CmsError) {
      console.warn(`[cms] ${e.message}`);
    } else {
      console.warn(`[cms] unexpected error`, e);
    }
    return null;
  }
}
