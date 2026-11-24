import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(resolve(DIR, rel), "utf8");

let selector: string;
let links: string;
let css: string;
let behavior: string;
let header: string;
let overlay: string;
let es: any;
let en: any;

beforeAll(() => {
  selector = read("../LanguageSelector.astro");
  links = read("../LanguageLinks.astro");
  css = read("../languageSelector.css");
  behavior = read("../languageSelector.ts");
  header = read("../../header/Header.astro");
  overlay = read("../../menuOverlay/MenuOverlay.astro");
  es = JSON.parse(read("../../../i18n/es.json"));
  en = JSON.parse(read("../../../i18n/en.json"));
});

describe("LanguageSelector markup", () => {
  it("uses a native disclosure, never an ARIA menu", () => {
    expect(selector).toMatch(/<details[^>]*data-language-selector/);
    expect(selector).toMatch(/<summary/);
    expect(selector).not.toMatch(/role="menu/);
  });

  it("renders options as real links with lang, hreflang and aria-current", () => {
    expect(links).toMatch(/<a[\s\S]*?href=\{option\.href\}/);
    expect(links).toMatch(/\slang=\{option\.locale\}/);
    expect(links).toMatch(/hreflang=\{option\.locale\}/);
    expect(links).toMatch(/aria-current=\{option\.current \? "true" : undefined\}/);
  });

  it("names the trigger with its purpose and current language", () => {
    expect(selector).toMatch(/aria-label=\{t\("nav\.languageSelector", \{ language: current\.label \}\)\}/);
  });

  it("keeps the icons decorative and uses no flags", () => {
    const markup = selector + links;
    const svgs = markup.match(/<svg[^>]*>/g) ?? [];
    expect(svgs.length).toBeGreaterThanOrEqual(3);
    for (const svg of svgs) expect(svg).toContain('aria-hidden="true"');
    expect(markup).not.toMatch(/\p{Regional_Indicator}/u);
  });

  it("offers an always-visible variant for the mobile overlay", () => {
    expect(selector).toMatch(/data-language-options/);
    expect(overlay).toMatch(/<LanguageSelector\s+variant="inline"/);
    expect(header).toMatch(/<LanguageSelector\s+variant="disclosure"/);
  });

  it("removes the old ES/EN code toggles", () => {
    for (const source of [header, overlay]) {
      expect(source).not.toContain("i18n-toggle");
      expect(source).not.toContain("toUpperCase");
      expect(source).not.toContain("toggleLocale");
    }
  });

  it("closes the overlay when a language is chosen", () => {
    expect(overlay).toMatch(/querySelectorAll\("\.mobile-nav--link, \[data-language-link\]"\)/);
  });
});

describe("LanguageSelector behavior and styles", () => {
  it("closes on Escape, outside press and focus leaving", () => {
    for (const token of ['"Escape"', '"pointerdown"', '"focusout"', "summary.focus()"]) {
      expect(behavior).toContain(token);
    }
  });

  it("keeps only one header menu open", () => {
    expect(header).toMatch(/initLanguageSelector\(languageSelector, communityMenu\)/);
    for (const event of ['"mouseenter"', '"focusin"', '"toggle"']) expect(behavior).toContain(event);
  });

  it("meets target size, focus and reduced motion requirements", () => {
    expect(css).toMatch(/min-height:\s*44px/);
    expect(css).toMatch(/:focus-visible/);
    expect(css).toMatch(/prefers-reduced-motion:\s*reduce/);
  });
});

describe("language i18n keys", () => {
  it("states the purpose and current language in both locales", () => {
    expect(es.nav.languageSelector).toContain("{{language}}");
    expect(en.nav.languageSelector).toContain("{{language}}");
  });

  it("names the mobile language group in both locales", () => {
    expect(typeof es.nav.languageOptions).toBe("string");
    expect(typeof en.nav.languageOptions).toBe("string");
  });
});
