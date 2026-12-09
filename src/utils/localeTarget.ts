/**
 * Pure locale-switch targets: where a page goes in the other language.
 *
 * Every result is a route that exists. A slug missing from the target locale
 * goes to that locale's closest index, and so does missing availability data.
 */

export type SiteLocale = "es" | "en";

export interface LocaleAvailability {
  /** Listing slugs published in the target locale. */
  listings?: readonly string[];
  /** Community slugs available in the target locale. */
  communities?: readonly string[];
}

export interface LanguageOption {
  locale: SiteLocale;
  /** Always written in its own language. */
  label: string;
  href: string;
  current: boolean;
}

const LANGUAGES: readonly { locale: SiteLocale; label: string }[] = [
  { locale: "es", label: "Español" },
  { locale: "en", label: "English" },
];

const BILINGUAL_PAGES = new Set(["sitios", "buenas-practicas", "favoritos", "legal/privacy-notice"]);
const SPANISH_ONLY_PAGE = /^offline$/;
const LISTING_PAGE = /^sitios\/([^/]+)$/;
const COMMUNITY_PAGE = /^comunidades\/([^/]+)$/;

/** Path without locale prefix or surrounding slashes ("" for the home). */
function routeOf(pathname: string): string {
  const route = pathname.replace(/^\/+|\/+$/g, "");
  if (route === "en") return "";
  return route.startsWith("en/") ? route.slice(3) : route;
}

function localized(route: string, locale: SiteLocale): string {
  const prefix = locale === "en" ? "/en/" : "/";
  return route ? `${prefix}${route}/` : prefix;
}

/** Which slug list a page needs to resolve its target, if any. */
export function requiredAvailability(pathname: string): "listings" | "communities" | null {
  const route = routeOf(pathname);
  if (LISTING_PAGE.test(route)) return "listings";
  if (COMMUNITY_PAGE.test(route)) return "communities";
  return null;
}

export function localeTargetPath(
  pathname: string,
  target: SiteLocale,
  availability: LocaleAvailability = {},
): string {
  const route = routeOf(pathname);

  if (BILINGUAL_PAGES.has(route)) return localized(route, target);

  const listing = route.match(LISTING_PAGE)?.[1];
  if (listing) {
    return availability.listings?.includes(listing) ? localized(route, target) : localized("sitios", target);
  }

  const community = route.match(COMMUNITY_PAGE)?.[1];
  if (community) {
    return availability.communities?.includes(community) ? localized(route, target) : localized("", target);
  }

  if (target === "es" && SPANISH_ONLY_PAGE.test(route)) return localized(route, "es");

  return localized("", target);
}

/** Both languages in a fixed order; `availability` describes the other one. */
export function languageOptionsFor(
  pathname: string,
  current: SiteLocale,
  availability: LocaleAvailability = {},
): LanguageOption[] {
  return LANGUAGES.map(({ locale, label }) => ({
    locale,
    label,
    current: locale === current,
    href: locale === current ? localized(routeOf(pathname), locale) : localeTargetPath(pathname, locale, availability),
  }));
}
