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
});
