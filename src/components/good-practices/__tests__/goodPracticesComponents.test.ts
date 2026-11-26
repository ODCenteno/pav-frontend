import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DIR = resolve(__dirname, "..");
const PAGES = resolve(__dirname, "../../../pages");
const read = (path: string) => readFileSync(path, "utf8");

describe("CampaignBlock", () => {
  const source = read(resolve(DIR, "CampaignBlock.astro"));

  it("imports its co-located CSS", () => {
    expect(existsSync(resolve(DIR, "campaignBlock.css"))).toBe(true);
    expect(source).toMatch(/import\s+["']\.\/campaignBlock\.css["']/);
  });

  it("takes the contract CampaignBlock type", () => {
    expect(source).toMatch(/import type \{ CampaignBlock[^}]*\} from ["']@\/types\/good-practices\.type["']/);
  });

  it("renders the logo lazily with an alt text, the title and the description", () => {
    expect(source).toMatch(/<img[\s\S]*class="campaign-block__logo"[\s\S]*loading="lazy"/);
    expect(source).toContain('t("goodPractices.campaignLogoAlt"');
    expect(source).toMatch(/<h2[^>]*class="campaign-block__title"/);
    expect(source).toMatch(/class="campaign-block__description"/);
  });

  it("renders an external link button only when a url is set", () => {
    expect(source).toMatch(/\{campaign\.url\s*&&/);
    expect(source).toMatch(/class="[^"]*campaign-block__cta"[\s\S]*target="_blank"[\s\S]*rel="noopener noreferrer"/);
    expect(source).toContain('t("goodPractices.newTab")');
  });
});

describe("MapFigure", () => {
  const source = read(resolve(DIR, "MapFigure.astro"));

  it("reuses the guide's fullscreen ExpandableImage viewer", () => {
    expect(source).toMatch(/import\s+ExpandableImage\s+from\s+["'][^"']*guide\/ExpandableImage["']/);
    expect(source).toMatch(/<ExpandableImage[\s\S]*client:visible/);
  });

  it("renders an optional external link button that opens in a new tab", () => {
    expect(source).toMatch(/\{linkHref\s*&&/);
    expect(source).toMatch(/class="[^"]*map-figure__cta"[\s\S]*target="_blank"[\s\S]*rel="noopener noreferrer"/);
  });
});

describe("VisitorTips", () => {
  const source = read(resolve(DIR, "VisitorTips.astro"));

  it("renders a titled list of tips", () => {
    expect(source).toMatch(/<h2[^>]*class="visitor-tips__title"/);
    expect(source).toMatch(/<ul[^>]*class="visitor-tips__list"/);
    expect(source).toMatch(/\{tips\.map\(/);
  });
});

describe("GoodPracticesPage", () => {
  const source = read(resolve(DIR, "GoodPracticesPage.astro"));

  it("renders the sections in the order of the brief", () => {
    const markers = [
      "<HeroPage",
      "<SectionIntro",
      "<GuideProtectedArea",
      "<GuideInfluenceArea",
      'id="anp-map"',
      "<GuideFishingRefuge",
      'id="refuge-map"',
      "<GuideRecommendations",
      "<VisitorTips",
      "<CampaignBlock",
      "<CtaSection",
    ];
    const positions = markers.map((m) => source.indexOf(m));
    positions.forEach((p, i) => expect(p, markers[i]).toBeGreaterThan(-1));
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
  });

  it("ends with a CTA panel with one themed action per community", () => {
    expect(source).toMatch(/communities:\s*Community\[\]/);
    expect(source).toMatch(/communityActions\(communities,/);
    expect(source).toMatch(/<CtaSection[\s\S]*?actions=\{ctaActions\}/);
  });

  it("reuses the guide components instead of copying them", () => {
    for (const name of ["GuideProtectedArea", "GuideInfluenceArea", "GuideFishingRefuge", "GuideRecommendations"]) {
      expect(source).toMatch(new RegExp(`import ${name} from ["']@/components/guide/${name}\\.astro["']`));
    }
  });

  it("builds guide props through the tested view helpers", () => {
    for (const fn of [
      "toProtectedAreaProps",
      "toInfluenceProps",
      "toFishingProps",
      "toRecommendationsProps",
      "resolveConanpButtonHref",
    ]) {
      expect(source).toMatch(new RegExp(`${fn}\\(page[,)]`));
    }
  });

  it("takes SEO copy from the goodPractices namespace", () => {
    expect(source).toContain('t("goodPractices.seo.siteTitle")');
    expect(source).toContain('t("goodPractices.seo.siteDescription")');
  });
});

describe("buenas-practicas routes", () => {
  for (const route of ["buenas-practicas.astro", "en/buenas-practicas.astro"]) {
    it(`${route} prerenders the page from getGoodPracticesPage`, () => {
      const path = resolve(PAGES, route);
      expect(existsSync(path)).toBe(true);
      const source = read(path);
      expect(source).toMatch(/export const prerender = true/);
      expect(source).toMatch(/getGoodPracticesPage\(locale\)/);
      expect(source).toMatch(/<GoodPracticesPage page=\{page\} locale=\{locale\}/);
      expect(source).toMatch(/getCommunities\(locale\)/);
      expect(source).toMatch(/communities=\{communities\}/);
    });
  }
});

describe("GuideFishingRefuge layout", () => {
  const guideDir = resolve(DIR, "../guide");
  const source = read(resolve(guideDir, "GuideFishingRefuge.astro"));
  const css = read(resolve(guideDir, "guideFishing.css"));

  it("renders the media band before the content", () => {
    expect(source.indexOf('class="guide-fishing__media"')).toBeLessThan(
      source.indexOf('class="guide-fishing__content"'),
    );
  });

  it("stacks the media band on top at every breakpoint", () => {
    expect(css).not.toMatch(/grid-template-columns:\s*1fr\s+1\.4fr/);
  });

  it("keeps the media as a centered square tile above the text", () => {
    const inner = css.match(/\.guide-fishing__media-inner\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(inner).toMatch(/aspect-ratio:\s*1\s*\/\s*1/);
    expect(inner).toMatch(/max-width:\s*\d+px/);
    expect(css).toMatch(/\.guide-fishing__media\s*\{[^}]*justify-content:\s*center/);
  });

  it("uses a solid color for the rule bullets instead of gradient text", () => {
    const bullet = css.match(/\.guide-fishing__rule-bullet\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(bullet).not.toMatch(/background-clip|text-fill-color/);
    expect(bullet).toMatch(/color:\s*var\(--color-primary\)/);
  });
});

describe("MapFigure spacing", () => {
  const css = read(resolve(DIR, "mapFigure.css"));

  it("keeps the standard section padding above the map image", () => {
    expect(css).not.toMatch(/\.map-figure\s*\{[^}]*padding-top:\s*0/);
  });
});

describe("GuideRecommendations cards", () => {
  const css = read(resolve(DIR, "../guide/guideRecommendations.css"));
  const rule = (selector: string) =>
    css.match(new RegExp(`${selector.replace(/[.:]/g, (c) => "\\" + c)}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
  const item = rule(".guide-recommendations__item");

  it("stacks the number above the text in a single column", () => {
    expect(item).not.toMatch(/grid-template-columns:\s*auto\s+1fr/);
    expect(item).toMatch(/grid-template-columns:\s*1fr/);
  });

  it("uses a flat background that differs from the section", () => {
    expect(item).toMatch(/background:\s*var\(--color-white\)/);
    expect(item).not.toMatch(/gradient|backdrop-filter/);
    expect(rule(".guide-recommendations")).toMatch(/gradient-sea-glass-warm/);
  });

  it("does not lift on hover, since the cards are not interactive", () => {
    expect(css).not.toMatch(/\.guide-recommendations__item:hover/);
  });

  it("uses a solid color for the number instead of gradient text", () => {
    const num = rule(".guide-recommendations__num");
    expect(num).not.toMatch(/background-clip|text-fill-color/);
    expect(num).toMatch(/color:\s*var\(--color-primary\)/);
  });

  it("caps the grid at two columns so ten cards form even rows", () => {
    expect(css).not.toMatch(/repeat\(3,\s*1fr\)/);
    expect(css).toMatch(/repeat\(2,\s*1fr\)/);
  });
});
