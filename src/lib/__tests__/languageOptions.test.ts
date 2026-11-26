import { beforeEach, describe, expect, it, vi } from "vitest";

const { getListingSlugsWithFallback, getCommunities } = vi.hoisted(() => ({
  getListingSlugsWithFallback: vi.fn(),
  getCommunities: vi.fn(),
}));

vi.mock("@/lib/cms", () => ({ getListingSlugsWithFallback }));
vi.mock("@/lib/cms/community", () => ({ getCommunities }));

import { getLanguageOptions } from "../languageOptions";
import { CmsError } from "@/lib/cms/http";

const hrefOf = (options: { locale: string; href: string }[], locale: string) =>
  options.find((o) => o.locale === locale)?.href;

describe("getLanguageOptions", () => {
  beforeEach(() => {
    getListingSlugsWithFallback.mockReset();
    getCommunities.mockReset();
  });

  it("makes no CMS request on pages that do not depend on a slug", async () => {
    const options = await getLanguageOptions("/favoritos/", "es");
    expect(hrefOf(options, "en")).toBe("/en/favoritos/");
    expect(getListingSlugsWithFallback).not.toHaveBeenCalled();
    expect(getCommunities).not.toHaveBeenCalled();
  });

  it("reads the target locale's listing slugs on a listing page", async () => {
    getListingSlugsWithFallback.mockResolvedValue(["museo-la-concha"]);
    const options = await getLanguageOptions("/sitios/museo-la-concha/", "es");
    expect(getListingSlugsWithFallback).toHaveBeenCalledWith("en");
    expect(hrefOf(options, "en")).toBe("/en/sitios/museo-la-concha/");
  });

  it("uses the Strapi locale code when the target is Spanish", async () => {
    getListingSlugsWithFallback.mockResolvedValue(["museo-la-concha"]);
    const options = await getLanguageOptions("/en/sitios/museo-la-concha/", "en");
    expect(getListingSlugsWithFallback).toHaveBeenCalledWith("es-MX");
    expect(hrefOf(options, "es")).toBe("/sitios/museo-la-concha/");
  });

  it("sends a listing without translation to the target index", async () => {
    getListingSlugsWithFallback.mockResolvedValue(["museo-la-concha"]);
    const options = await getLanguageOptions("/sitios/llantera-el-chato/", "es");
    expect(hrefOf(options, "en")).toBe("/en/sitios/");
  });

  it("reads the target locale's communities on a community page", async () => {
    getCommunities.mockResolvedValue([{ slug: "rancho-san-cosme" }]);
    const options = await getLanguageOptions("/comunidades/rancho-san-cosme/", "es");
    expect(getCommunities).toHaveBeenCalledWith("en");
    expect(hrefOf(options, "en")).toBe("/en/comunidades/rancho-san-cosme/");
  });

  it("falls back to the safe index when the availability lookup fails", async () => {
    getListingSlugsWithFallback.mockRejectedValue(new Error("CMS down"));
    getCommunities.mockRejectedValue(new Error("CMS down"));
    expect(hrefOf(await getLanguageOptions("/sitios/museo-la-concha/", "es"), "en")).toBe("/en/sitios/");
    expect(hrefOf(await getLanguageOptions("/comunidades/rancho-san-cosme/", "es"), "en")).toBe("/en/");
  });

  it("lets a broken CMS fail a production build instead of hiding it", async () => {
    vi.stubEnv("PROD", true);
    vi.stubEnv("DEV", false);
    vi.stubEnv("STRAPI_USE_DEV_FALLBACK", undefined as unknown as string);
    getListingSlugsWithFallback.mockRejectedValue(new CmsError("GET /listings failed: HTTP 500", 500));
    await expect(getLanguageOptions("/sitios/museo-la-concha/", "es")).rejects.toThrow(/500/);
    vi.unstubAllEnvs();
  });
});
