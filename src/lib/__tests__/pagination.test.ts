import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("astro:i18n", () => ({
  getRelativeLocaleUrl: (locale: string, path: string) => `/${locale}/${path}`,
}));
vi.mock("astro:env", () => ({}));

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

import { clearCmsCache, strapiGetAll } from "../cms/http";
import { getCategories, getListings, getListingSlugsWithFallback, getListingsByCategorySlug } from "../cms";

const PAGE_SIZE = 100;

/** Serves `total` listings in Strapi pages, honoring pagination[page]. */
function serve(total: number, withMeta = true) {
  fetchMock.mockImplementation((url: string) => {
    const params = new URL(url).searchParams;
    const page = Number(params.get("pagination[page]") ?? "1");
    const start = (page - 1) * PAGE_SIZE;
    const data = Array.from({ length: Math.max(0, Math.min(PAGE_SIZE, total - start)) }, (_, i) => ({
      id: start + i + 1,
      attributes: { slug: `item-${start + i + 1}`, title: `Item ${start + i + 1}`, name: `C ${start + i}` },
    }));
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const body = withMeta ? { data, meta: { pagination: { page, pageSize: PAGE_SIZE, pageCount, total } } } : { data };
    return Promise.resolve({
      ok: true,
      status: 200,
      statusText: "OK",
      text: () => Promise.resolve(JSON.stringify(body)),
      json: () => Promise.resolve(body),
    });
  });
}

const pagesRequested = () =>
  fetchMock.mock.calls.map((call) => new URL(String(call[0])).searchParams.get("pagination[page]"));

beforeEach(() => {
  fetchMock.mockReset();
  clearCmsCache();
});

describe("strapiGetAll", () => {
  it("walks every page and concatenates the data", async () => {
    serve(250);
    const res = await strapiGetAll<{ slug: string }>("/listings", { locale: "es-MX" });
    expect(res).toHaveLength(250);
    expect(pagesRequested()).toEqual(["1", "2", "3"]);
    for (const call of fetchMock.mock.calls) {
      expect(new URL(String(call[0])).searchParams.get("pagination[pageSize]")).toBe(String(PAGE_SIZE));
    }
  });

  it("stops after one request when everything fits in the first page", async () => {
    serve(24);
    expect(await strapiGetAll("/listings", {})).toHaveLength(24);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("trusts a single page when the response has no pagination meta", async () => {
    serve(30, false);
    expect(await strapiGetAll("/listings", {})).toHaveLength(30);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("list fetchers return more than 100 items", () => {
  it.each([
    ["getListings", () => getListings("es-MX")],
    ["getListingsByCategorySlug", () => getListingsByCategorySlug("services", "es-MX")],
    ["getListingSlugsWithFallback", () => getListingSlugsWithFallback("es-MX")],
    ["getCategories", () => getCategories("es-MX")],
  ] as const)("%s", async (_name, run) => {
    serve(130);
    const items = await run();
    expect(items).toHaveLength(130);
    expect(pagesRequested()).toEqual(["1", "2"]);
  });
});
