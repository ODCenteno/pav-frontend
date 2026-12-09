import { describe, expect, it } from "vitest";
import { languageOptionsFor, localeTargetPath, requiredAvailability } from "../localeTarget";

const EN_LISTINGS = ["restaurante-brisa-del-mar", "museo-la-concha"];
const ES_LISTINGS = [...EN_LISTINGS, "llantera-el-chato", "restaurante-vista-al-mar"];
const COMMUNITIES = ["puerto-agua-verde", "rancho-san-cosme"];

describe("localeTargetPath", () => {
  it.each([
    ["/", "en", "/en/"],
    ["/en", "es", "/"],
    ["/en/", "es", "/"],
    ["/sitios", "en", "/en/sitios/"],
    ["/en/sitios/", "es", "/sitios/"],
    ["/buenas-practicas/", "en", "/en/buenas-practicas/"],
    ["/en/buenas-practicas", "es", "/buenas-practicas/"],
    ["/favoritos/", "en", "/en/favoritos/"],
    ["/en/favoritos/", "es", "/favoritos/"],
  ] as const)("maps the bilingual page %s to %s as %s", (path, target, expected) => {
    expect(localeTargetPath(path, target)).toBe(expected);
  });

  it("keeps a listing that exists in the target locale", () => {
    expect(localeTargetPath("/sitios/museo-la-concha/", "en", { listings: EN_LISTINGS })).toBe(
      "/en/sitios/museo-la-concha/",
    );
    expect(localeTargetPath("/en/sitios/museo-la-concha/", "es", { listings: ES_LISTINGS })).toBe(
      "/sitios/museo-la-concha/",
    );
  });

  it.each(["llantera-el-chato", "restaurante-vista-al-mar"])(
    "sends the ES-only listing %s to the EN listings index",
    (slug) => {
      expect(localeTargetPath(`/sitios/${slug}/`, "en", { listings: EN_LISTINGS })).toBe("/en/sitios/");
    },
  );

  it("sends an EN-only listing to the ES listings index", () => {
    expect(localeTargetPath("/en/sitios/only-english/", "es", { listings: ES_LISTINGS })).toBe("/sitios/");
  });

  it("keeps a community that exists in the target locale", () => {
    expect(localeTargetPath("/comunidades/rancho-san-cosme/", "en", { communities: COMMUNITIES })).toBe(
      "/en/comunidades/rancho-san-cosme/",
    );
  });

  it("sends a community missing in the target locale to that locale's home", () => {
    expect(localeTargetPath("/comunidades/nueva/", "en", { communities: COMMUNITIES })).toBe("/en/");
    expect(localeTargetPath("/en/comunidades/new/", "es", { communities: COMMUNITIES })).toBe("/");
  });

  it("falls back to the safe index when availability data is missing or empty", () => {
    expect(localeTargetPath("/sitios/museo-la-concha/", "en")).toBe("/en/sitios/");
    expect(localeTargetPath("/sitios/museo-la-concha/", "en", { listings: [] })).toBe("/en/sitios/");
    expect(localeTargetPath("/comunidades/rancho-san-cosme/", "en")).toBe("/en/");
  });

  it("keeps the same legal page across languages", () => {
    expect(localeTargetPath("/legal/privacy-notice/", "en")).toBe("/en/legal/privacy-notice/");
    expect(localeTargetPath("/legal/privacy-notice", "en")).toBe("/en/legal/privacy-notice/");
    expect(localeTargetPath("/en/legal/privacy-notice/", "es")).toBe("/legal/privacy-notice/");
  });

  it.each(["/offline", "/offline/"])(
    "sends the ES-only route %s to the EN home",
    (path) => {
      expect(localeTargetPath(path, "en")).toBe("/en/");
    },
  );

  it("keeps ES-only routes when the target is Spanish", () => {
    expect(localeTargetPath("/offline/", "es")).toBe("/offline/");
  });

  it("sends unknown routes to the target home", () => {
    expect(localeTargetPath("/no-existe/", "en")).toBe("/en/");
    expect(localeTargetPath("/en/unknown/", "es")).toBe("/");
    expect(localeTargetPath("/sitios/a/b/", "en")).toBe("/en/");
  });

  it("does not treat a path that only starts with 'en' as English", () => {
    expect(localeTargetPath("/encuentros/", "es")).toBe("/");
  });
});

describe("requiredAvailability", () => {
  it.each([
    ["/sitios/museo-la-concha/", "listings"],
    ["/en/sitios/museo-la-concha", "listings"],
    ["/comunidades/rancho-san-cosme/", "communities"],
    ["/en/comunidades/rancho-san-cosme/", "communities"],
    ["/", null],
    ["/sitios/", null],
    ["/favoritos/", null],
    ["/legal/privacy-notice/", null],
  ] as const)("for %s needs %s", (path, expected) => {
    expect(requiredAvailability(path)).toBe(expected);
  });
});

describe("languageOptionsFor", () => {
  it("lists both languages in a fixed order, named in their own language", () => {
    const options = languageOptionsFor("/", "en");
    expect(options.map((o) => [o.locale, o.label])).toEqual([
      ["es", "Español"],
      ["en", "English"],
    ]);
  });

  it("marks only the current language and links it to the current page", () => {
    const [es, en] = languageOptionsFor("/en/sitios/museo-la-concha", "en", { listings: ES_LISTINGS });
    expect(en).toMatchObject({ current: true, href: "/en/sitios/museo-la-concha/" });
    expect(es).toMatchObject({ current: false, href: "/sitios/museo-la-concha/" });
  });

  it("never links the other language to a missing page", () => {
    const [, en] = languageOptionsFor("/sitios/llantera-el-chato/", "es", { listings: EN_LISTINGS });
    expect(en.href).toBe("/en/sitios/");
  });
});
