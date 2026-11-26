import { getListingSlugsWithFallback } from "@/lib/cms";
import { getCommunities } from "@/lib/cms/community";
import { rethrowIfFatal } from "@/lib/cms/http";
import {
  languageOptionsFor,
  requiredAvailability,
  type LanguageOption,
  type LocaleAvailability,
  type SiteLocale,
} from "@/utils/localeTarget";

const STRAPI_LOCALE: Record<SiteLocale, string> = { es: "es-MX", en: "en" };

/**
 * Reads only the slug list this page needs, through the cached CMS helpers
 * that `getStaticPaths` already uses. A failed lookup leaves availability
 * empty, so the target falls back to a safe index page.
 */
async function availabilityFor(pathname: string, target: SiteLocale): Promise<LocaleAvailability> {
  const needed = requiredAvailability(pathname);
  try {
    if (needed === "listings") {
      return { listings: await getListingSlugsWithFallback(STRAPI_LOCALE[target]) };
    }
    if (needed === "communities") {
      const communities = await getCommunities(STRAPI_LOCALE[target]);
      return { communities: communities.map((community) => community.slug) };
    }
  } catch (error) {
    // A broken CMS must still fail a production build.
    rethrowIfFatal(error);
    return {};
  }
  return {};
}

export async function getLanguageOptions(pathname: string, locale: string): Promise<LanguageOption[]> {
  const current: SiteLocale = locale.startsWith("en") ? "en" : "es";
  const target: SiteLocale = current === "en" ? "es" : "en";
  return languageOptionsFor(pathname, current, await availabilityFor(pathname, target));
}
