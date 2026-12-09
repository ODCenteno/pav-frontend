import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../../..");
const IMAGE = /\.(jpe?g|png|webp|avif|gif|svg)$/i;
const TEXT = /\.(astro|tsx?|jsx?|mjs|css|json|webmanifest|html|xml|txt)$/i;

/** Source originals kept on purpose next to the served WebP badges (docs/contracts/redesign-data-contract.md). */
const KEPT = new Set(["public/images/communities/donkey.png", "public/images/communities/fish.png"]);

function walk(dir: string, keep: RegExp): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return walk(path, keep);
    return keep.test(name) ? [path] : [];
  });
}

describe("images", () => {
  it("every image under public/images and src/images is referenced by filename", () => {
    const images = [...walk(join(ROOT, "public/images"), IMAGE), ...walk(join(ROOT, "src/images"), IMAGE)];
    const text = [...walk(join(ROOT, "src"), TEXT), ...walk(join(ROOT, "public"), TEXT), join(ROOT, "astro.config.mjs")]
      .map((path) => readFileSync(path, "utf8"))
      .join("\n");
    const unreferenced = images
      .map((path) => relative(ROOT, path))
      .filter((path) => !KEPT.has(path) && !text.includes(basename(path)));
    expect(unreferenced).toEqual([]);
  });
});
