import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Same mock style as cms.test.ts: stub astro:i18n and astro:env, mock fetch.
vi.mock("astro:i18n", () => ({
  getRelativeLocaleUrl: (locale: string, path: string) => {
    const normalized = (path || "").replace(/^\/+/, "");
    if (!normalized) return locale === "en" ? "/en" : "/";
    return locale === "en" ? `/en/${normalized}` : `/${normalized}`;
  },
}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

vi.mock("astro:env", () => ({}));

import { clearCmsCache, CmsMissingContentError, strapiGet, strapiGetOne } from "../http";
import { isStrictCmsBuild } from "../mode";
import {
  getHomepageWithFallback,
  getListingBySlugWithFallback,
  getListingSlugsWithFallback,
  getListingsWithFallback,
} from "../../cms";
import { getCommunities } from "../community";
import { getGoodPracticesPage } from "../goodPractices";
import { getSiteSettings } from "../../../config/siteSettings";

const json = (body: unknown, status = 200, statusText = "OK") =>
  ({
    ok: status >= 200 && status < 300,
    status,
    statusText,
    text: () => Promise.resolve(JSON.stringify(body)),
    json: () => Promise.resolve(body),
  }) as any;

/** What Strapi's proxy answers for a single type or locale that does not exist. */
const adminHtml = () =>
  ({
    ok: true,
    status: 200,
    statusText: "OK",
    text: () => Promise.resolve("<!DOCTYPE html><html><body>Strapi admin</body></html>"),
    json: () => Promise.reject(new SyntaxError("Unexpected token '<'")),
  }) as any;

const failure = (status: number, statusText = "Error") =>
  ({
    ok: false,
    status,
    statusText,
    text: () => Promise.resolve("internal details that must not be echoed"),
    json: () => Promise.resolve({}),
  }) as any;

const listing = (slug: string) => ({ id: slug.length, attributes: { slug, title: slug } });

function strictBuild() {
  vi.stubEnv("PROD", true);
  vi.stubEnv("DEV", false);
  vi.stubEnv("STRAPI_USE_DEV_FALLBACK", undefined as unknown as string);
}

/** Runs a request while fake timers fast-forward the retry backoff. */
async function settle<T>(promise: Promise<T>): Promise<T> {
  const result = promise.then(
    (value) => ({ ok: true as const, value }),
    (error: unknown) => ({ ok: false as const, error }),
  );
  await vi.runAllTimersAsync();
  const outcome = await result;
  if (outcome.ok) return outcome.value;
  throw outcome.error;
}

let warn: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchMock.mockReset();
  clearCmsCache();
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  warn.mockRestore();
});

describe("strict mode detection", () => {
  it("is strict only for production builds without the dev fallback", () => {
    expect(isStrictCmsBuild()).toBe(false);
    strictBuild();
    expect(isStrictCmsBuild()).toBe(true);
    vi.stubEnv("STRAPI_USE_DEV_FALLBACK", "true");
    expect(isStrictCmsBuild()).toBe(false);
  });
});

describe("transport failures fail a production build", () => {
  beforeEach(strictBuild);

  it("names the endpoint and status, without echoing the response body", async () => {
    fetchMock.mockResolvedValue(failure(500, "Internal Server Error"));
    const error = await settle(strapiGet("/listings", { locale: "es-MX" })).catch((e) => e);
    expect(error).toBeInstanceOf(Error);
    expect(error.message).toMatch(/GET \/listings/);
    expect(error.message).toMatch(/locale=es-MX/);
    expect(error.message).toMatch(/500/);
    expect(error.message).not.toContain("internal details");
    expect(error.message).not.toMatch(/Bearer|Authorization|token/i);
  });

  it("does not retry a 500", async () => {
    fetchMock.mockResolvedValue(failure(500));
    await expect(settle(strapiGet("/listings", { locale: "en" }))).rejects.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it.each([401, 403])("fails on %i", async (status) => {
    fetchMock.mockResolvedValue(failure(status, "Forbidden"));
    await expect(settle(strapiGet("/communities", { locale: "en" }))).rejects.toThrow(new RegExp(String(status)));
  });

  it("retries transient failures, then succeeds", async () => {
    fetchMock
      .mockRejectedValueOnce(new TypeError("Network connection lost."))
      .mockResolvedValueOnce(failure(503, "Service Unavailable"))
      .mockResolvedValueOnce(json({ data: [listing("a")] }));
    const res = await settle(strapiGet<{ slug: string }>("/listings", { locale: "es-MX", page: 1 }));
    expect(res.data).toHaveLength(1);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("gives up after the last retry and says how many attempts were made", async () => {
    fetchMock.mockRejectedValue(new TypeError("Network connection lost."));
    await expect(settle(strapiGet("/listings", { locale: "es-MX", page: 2 }))).rejects.toThrow(
      /network error.*Network connection lost.*3 attempts/,
    );
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it.each([502, 504])("retries %i before failing", async (status) => {
    fetchMock.mockResolvedValue(failure(status, "Gateway"));
    await expect(settle(strapiGet("/listings", { locale: "en", status }))).rejects.toThrow(new RegExp(String(status)));
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("fails a required collection that answers with the admin HTML page", async () => {
    fetchMock.mockResolvedValue(adminHtml());
    await expect(settle(strapiGet("/listings", { locale: "fr" }))).rejects.toThrow(/non-JSON/);
  });

  it("surfaces a transport failure through the page-level fetchers", async () => {
    fetchMock.mockResolvedValue(failure(500));
    await expect(settle(getListingsWithFallback("es-MX"))).rejects.toThrow(/\/listings.*500/);
    await expect(settle(getCommunities("es-MX"))).rejects.toThrow(/\/communities.*500/);
  });

  it("does not let site settings swallow a broken CMS", async () => {
    fetchMock.mockResolvedValue(failure(500));
    await expect(settle(getSiteSettings())).rejects.toThrow(/\/site-global.*500/);
  });
});

describe("critical collections must not be empty", () => {
  beforeEach(strictBuild);

  it("fails when the CMS returns no listings", async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));
    await expect(settle(getListingsWithFallback("es-MX"))).rejects.toThrow(/listings \(es-MX\).*0.*at least 1/);
  });

  it("fails when the listing index returns no slugs", async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));
    await expect(settle(getListingSlugsWithFallback("en"))).rejects.toThrow(/listings \(en\).*0.*at least 1/);
  });

  it("fails instead of serving fixture communities", async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));
    await expect(settle(getCommunities("en"))).rejects.toThrow(/communities \(en\).*0.*at least 1/);
  });

  it("honors a higher floor from the environment", async () => {
    vi.stubEnv("CMS_MIN_LISTINGS", "3");
    fetchMock.mockResolvedValue(json({ data: [listing("a"), listing("bb")] }));
    await expect(settle(getListingsWithFallback("es-MX"))).rejects.toThrow(/2.*at least 3.*CMS_MIN_LISTINGS/);
  });

  it("rejects an invalid floor instead of ignoring it", async () => {
    vi.stubEnv("CMS_MIN_COMMUNITIES", "zero");
    fetchMock.mockResolvedValue(json({ data: [{ id: 1, attributes: { slug: "puerto-agua-verde" } }] }));
    await expect(settle(getCommunities("es-MX"))).rejects.toThrow(/CMS_MIN_COMMUNITIES/);
  });

  it("passes when the floor is met", async () => {
    fetchMock.mockResolvedValue(json({ data: [listing("a")] }));
    await expect(settle(getListingsWithFallback("en"))).resolves.toHaveLength(1);
  });
});

describe("a listed detail that cannot be fetched fails the build", () => {
  beforeEach(strictBuild);

  it("fails when the detail request returns nothing for an indexed slug", async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));
    await expect(settle(getListingBySlugWithFallback("llantera-el-chato", "es-MX"))).rejects.toThrow(
      /llantera-el-chato.*es-MX/,
    );
  });

  it("fails when the detail request breaks", async () => {
    fetchMock.mockResolvedValue(failure(500));
    await expect(settle(getListingBySlugWithFallback("museo-la-concha", "en"))).rejects.toThrow(/\/listings.*500/);
  });
});

describe("intentional fallbacks only warn", () => {
  beforeEach(strictBuild);

  it("treats an optional single type that answers 404 as missing content", async () => {
    fetchMock.mockResolvedValue(failure(404, "Not Found"));
    await expect(settle(strapiGetOne("/good-practices-page", { locale: "en" }))).rejects.toBeInstanceOf(
      CmsMissingContentError,
    );
  });

  it("serves the good-practices fallback when the locale returns the admin HTML", async () => {
    fetchMock.mockResolvedValue(adminHtml());
    const page = await settle(getGoodPracticesPage("en"));
    expect(page.hero?.title).toBe("Good Practices and Sustainable Tourism");
    expect(warn).toHaveBeenCalledWith(expect.stringMatching(/good-practices-page.*locale=en.*fallback/));
  });

  it("serves the homepage fallback when the single type is missing", async () => {
    fetchMock.mockResolvedValue(failure(404, "Not Found"));
    const home = await settle(getHomepageWithFallback("es-MX"));
    expect(home.hero.title).toBeTruthy();
    expect(warn).toHaveBeenCalled();
  });

  it("names every homepage section it fills from the built-in copy", async () => {
    // Production es-MX today: the entry exists but only the region map is set.
    fetchMock.mockResolvedValue(
      json({
        data: {
          id: 16,
          hero: null,
          quickFactsHeader: null,
          quickFacts: [],
          mapSection: null,
          finalCta: null,
          regionMapImage: { url: "/uploads/map.png" },
        },
      }),
    );
    const home = await settle(getHomepageWithFallback("es-MX"));
    expect(home.hero.title).toBeTruthy();
    expect(warn).toHaveBeenCalledWith(
      expect.stringMatching(/\[build-guard\].*homepage \(es-MX\).*hero, quickFacts, mapSection, finalCta/),
    );
  });

  it("does not warn when the CMS homepage is complete", async () => {
    fetchMock.mockResolvedValue(
      json({
        data: {
          id: 13,
          hero: { title: "Hero", titleHighlight: "H", description: "D", ctaLabel: "Go", ctaLink: "/" },
          quickFactsHeader: { title: "Facts", subtitle: "S" },
          quickFacts: [{ title: "T", value: "V", description: "D" }],
          mapSection: { title: "Map", description: "D", buttonLabel: "B", buttonUrl: "#" },
          finalCta: { title: "CTA", description: "D", buttonLabel: "B", buttonLink: "#" },
        },
      }),
    );
    await settle(getHomepageWithFallback("en"));
    expect(warn).not.toHaveBeenCalledWith(expect.stringMatching(/homepage/));
  });

  it("serves default site settings when site-global answers the admin HTML", async () => {
    fetchMock.mockResolvedValue(adminHtml());
    const settings = await settle(getSiteSettings());
    expect(settings.metadata.siteName).toBe("Puerto Agua Verde");
  });

  it("does not retry missing content", async () => {
    fetchMock.mockResolvedValue(failure(404, "Not Found"));
    await settle(getGoodPracticesPage("es-MX"));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("dev and fallback builds behave as before", () => {
  it("keeps the seed fallback, without retries, when STRAPI_USE_DEV_FALLBACK=true", async () => {
    vi.stubEnv("PROD", true);
    vi.stubEnv("DEV", false);
    vi.stubEnv("STRAPI_USE_DEV_FALLBACK", "true");
    fetchMock.mockResolvedValue(failure(503));
    const listings = await settle(getListingsWithFallback("es-MX"));
    expect(listings.length).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps fixture communities and swallows errors in dev", async () => {
    fetchMock.mockResolvedValue(failure(500));
    const communities = await settle(getCommunities("es-MX"));
    expect(communities.map((c) => c.slug)).toEqual(["puerto-agua-verde", "rancho-san-cosme"]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("fills an empty homepage quietly in dev", async () => {
    fetchMock.mockResolvedValue(json({ data: { id: 16, hero: null, quickFacts: [] } }));
    const home = await settle(getHomepageWithFallback("es-MX"));
    expect(home.quickFacts.items.length).toBeGreaterThan(0);
    expect(warn).not.toHaveBeenCalledWith(expect.stringMatching(/homepage/));
  });

  it("still returns null for a missing detail in dev", async () => {
    fetchMock.mockResolvedValue(json({ data: [] }));
    await expect(settle(getListingBySlugWithFallback("not-in-seed", "es-MX"))).resolves.toBeNull();
  });
});
