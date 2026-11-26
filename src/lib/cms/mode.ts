/**
 * CMS fetch modes.
 *
 * - Dev fallback: `astro dev`, tests, and builds with
 *   `STRAPI_USE_DEV_FALLBACK=true` (E2E CI). CMS errors are logged and local
 *   seed data fills the gaps, exactly as before.
 * - Strict build: a production build without the dev fallback. A broken or
 *   empty CMS fails the build, so `wrangler deploy` never replaces the last
 *   good version with a gutted site.
 *
 * Both read the environment on every call so tests can stub it.
 */

/** Enabled by default in dev, disabled in production builds; override with STRAPI_USE_DEV_FALLBACK=true|false. */
export function useDevFallback(): boolean {
  const configured = import.meta.env.STRAPI_USE_DEV_FALLBACK;
  return configured === undefined ? Boolean(import.meta.env.DEV) : configured === "true";
}

export function isStrictCmsBuild(): boolean {
  return Boolean(import.meta.env.PROD) && !useDevFallback();
}
