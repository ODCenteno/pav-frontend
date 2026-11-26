/**
 * Build-time data guards.
 *
 * `assertMinimumItems` fails a strict production build (see
 * `src/lib/cms/mode.ts`) when a critical collection comes back below its
 * floor, so `wrangler deploy` never publishes a site without listings or
 * communities. Astro 7.4 stops the build when a prerendered page throws.
 *
 * Floors, per locale that is built (default 1):
 *   CMS_MIN_LISTINGS    - published listings
 *   CMS_MIN_COMMUNITIES - communities
 *
 * `assertBuildData` only warns: use it for data that may legitimately be
 * empty, such as featured listings.
 */
import { isStrictCmsBuild } from './cms/mode';

export type CriticalCollection = 'listings' | 'communities';

export const DEFAULT_MIN_ITEMS = 1;

const FLOOR_ENV: Record<CriticalCollection, string> = {
  listings: 'CMS_MIN_LISTINGS',
  communities: 'CMS_MIN_COMMUNITIES',
};

function configuredFloor(kind: CriticalCollection): number {
  // Literal accesses: Vite only inlines `import.meta.env.NAME` written out.
  const raw = kind === 'listings' ? import.meta.env.CMS_MIN_LISTINGS : import.meta.env.CMS_MIN_COMMUNITIES;
  if (raw === undefined || raw === '') return DEFAULT_MIN_ITEMS;
  const floor = Number(raw);
  if (!Number.isInteger(floor) || floor < 1) {
    throw new Error(`[build-guard] ${FLOOR_ENV[kind]}="${raw}" must be a whole number of at least 1.`);
  }
  return floor;
}

export function assertMinimumItems(kind: CriticalCollection, locale: string, count: number): void {
  if (!isStrictCmsBuild()) return;
  const floor = configuredFloor(kind);
  if (count >= floor) return;
  throw new Error(
    `[build-guard] ${kind} (${locale}): the CMS returned ${count}, expected at least ${floor} (${FLOOR_ENV[kind]}). ` +
      `Refusing to build so the last good deploy stays live.`,
  );
}

/**
 * Usage in page frontmatter:
 *   assertBuildData(featuredListings, '/ (featured)', locale);
 */
export function assertBuildData<T>(
  data: T[],
  pageName: string,
  locale: string,
): void {
  if (data.length > 0) return;

  const msg =
    `[build-guard] ⚠️  ${pageName} (${locale}): CMS returned 0 items. ` +
    `The page will render with fallback/empty data. ` +
    `Check STRAPI_URL, STRAPI_TOKEN, locale configuration, and that ` +
    `listings are published in Strapi.`;

  console.warn(msg);
}
