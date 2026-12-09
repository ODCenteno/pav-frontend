import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(__dirname, "../offline.astro"), "utf8");
const iconRule = source.match(/\.offline-icon\s*\{([^}]*)\}/)?.[1] ?? "";

describe("offline page icon", () => {
  it("uses a solid color instead of gradient-clipped text", () => {
    expect(iconRule).not.toMatch(/background-clip|text-fill-color|gradient/);
    expect(iconRule).toMatch(/color:\s*var\(--color-primary\)/);
  });

  it("puts the icon on its own centered row above the heading", () => {
    expect(iconRule).not.toMatch(/display:\s*inline-block/);
    expect(iconRule).toMatch(/display:\s*flex/);
    expect(iconRule).toMatch(/justify-content:\s*center/);
  });

  it("separates the retry icon from its label and hides it from screen readers", () => {
    // The gap comes from the global .btn rule; no local duplicate.
    const actionsBtn = source.match(/\.offline-actions \.btn\s*\{([^}]*)\}/)?.[1] ?? "";
    expect(actionsBtn).not.toMatch(/gap:/);
    expect(source).toMatch(/id="retry-btn"[^>]*>\s*<svg[^>]*aria-hidden="true"/);
  });
});
