import { beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * F9–F11: the frontend no longer requests or maps CMS fields that nothing
 * renders, so the backend can drop them:
 * community.highlights(Header), homepage.highlights(Header),
 * homepage.quickFactsImage1/2, stories.gallery, community-member
 * relatedMembers and social.
 */

vi.mock("astro:i18n", () => ({
  getRelativeLocaleUrl: (locale: string, path: string) => `/${locale}/${path}`,
}));
vi.mock("astro:env", () => ({}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

import * as cms from "../cms";
import { getCommunities } from "../cms/community";
import {
  transformCommunity,
  transformCommunityMember,
  transformHomepage,
  transformStory,
} from "../../utils/strapiTransformer";

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const ok = (data: unknown) =>
  ({
    ok: true,
    status: 200,
    statusText: "OK",
    text: () => Promise.resolve(JSON.stringify({ data })),
    json: () => Promise.resolve({ data }),
  }) as any;

function requestedQuery(): string {
  return decodeURIComponent(String(fetchMock.mock.calls[0][0]).split("?")[1] ?? "");
}

beforeEach(() => {
  fetchMock.mockReset();
  cms.clearCmsCache();
});

describe("populate no longer asks for removed fields", () => {
  it("homepage", async () => {
    fetchMock.mockResolvedValueOnce(ok({ id: 1 }));
    await cms.getHomepage("es-MX");
    const query = requestedQuery();
    for (const field of ["highlights", "highlightsHeader", "quickFactsImage1", "quickFactsImage2"]) {
      expect(query).not.toMatch(new RegExp(`=${field}(\\.|&|$)`));
    }
  });

  it("communities", async () => {
    fetchMock.mockResolvedValueOnce(ok([]));
    await getCommunities("es-MX");
    expect(requestedQuery()).not.toMatch(/highlights/);
  });

  it("listing stories keep their image but not a gallery", () => {
    const stories = Object.entries(cms.LISTING_FULL_POPULATE).filter(([key]) => key.startsWith("populate[stories]"));
    expect(stories).toEqual([["populate[stories][populate][0]", "image"]]);
  });

  it("drops the unused community-member fetchers (the only relatedMembers/social consumers)", () => {
    for (const name of [
      "getCommunityMembers",
      "getFeaturedCommunityMembers",
      "getCommunityMembersWithFallback",
      "getCommunityMemberBySlug",
    ]) {
      expect(cms, name).not.toHaveProperty(name);
    }
  });
});

describe("view models no longer carry removed fields", () => {
  it("homepage has no highlights and no quick facts images", () => {
    const out = transformHomepage({ id: 1, attributes: {} } as any, "es-MX");
    expect(out).not.toHaveProperty("highlights");
    expect(out.quickFacts).not.toHaveProperty("images");
  });

  it("community has no highlights", () => {
    const out = transformCommunity({ id: 1, attributes: { slug: "puerto-agua-verde" } } as any, "es-MX");
    expect(out).not.toHaveProperty("highlights");
    expect(out).not.toHaveProperty("highlightsHeader");
  });

  it("story has no gallery", () => {
    expect(transformStory({ title: "T", narrative: "N" } as any)).not.toHaveProperty("galleryUrls");
  });

  it("member has no related members and ignores a raw social field", () => {
    const out = transformCommunityMember(
      {
        id: 1,
        attributes: {
          slug: "m",
          name: "M",
          social: [{ platform: "whatsapp", handle: "+52 613 000 0000" }],
          relatedMembers: { data: [{ id: 2, attributes: { slug: "r", name: "R" } }] },
        },
      } as any,
      "es-MX",
    );
    expect(out).not.toHaveProperty("relatedMembers");
    expect(out.whatsapp).toBeUndefined();
    expect(out.social).toEqual([]);
  });
});

describe("dead components are deleted", () => {
  it("Highlights", () => {
    expect(existsSync(resolve(SRC, "components/main/highlights/Highlights.astro"))).toBe(false);
    expect(existsSync(resolve(SRC, "components/main/highlights/highlights.css"))).toBe(false);
  });
});
