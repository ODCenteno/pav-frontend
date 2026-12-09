import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function styleFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (name === "__tests__" || name === "node_modules") return [];
    if (statSync(path).isDirectory()) return styleFiles(path);
    return /\.(css|astro)$/.test(name) ? [path] : [];
  });
}

/** Every `selector { declarations }` block, flattened (nesting is not used). */
function rules(source: string): { selector: string; body: string }[] {
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map((m) => ({ selector: m[1].trim(), body: m[2] }));
}

const FILES = styleFiles(SRC).map((path) => ({ path: relative(SRC, path), source: readFileSync(path, "utf8") }));

describe("design rules", () => {
  it("never clips a gradient to text (emphasis comes from weight and size)", () => {
    const offenders = FILES.filter(({ source }) => /background-clip:\s*text|text-fill-color:\s*transparent/.test(source)).map(
      (f) => f.path,
    );
    expect(offenders).toEqual([]);
  });

  it("drops the unused gradient text token", () => {
    expect(readFileSync(join(SRC, "styles/globals.css"), "utf8")).not.toContain("--gradient-sea-text");
  });

  it("does not decorate headings with a one-sided accent bar", () => {
    const offenders = FILES.flatMap(({ path, source }) =>
      rules(source)
        .filter(({ selector }) => /(title|h1|h2)\)?::before$/.test(selector))
        .filter(({ body }) => /gradient-sea-bar/.test(body))
        .map(({ selector }) => `${path}: ${selector}`),
    );
    expect(offenders).toEqual([]);
  });

  it("does not put a one-sided stripe across rounded cards", () => {
    // A full-width pseudo-element pinned to one edge (`left: 0; right: 0` plus a
    // few px of height) is an accent stripe; cards use their full border instead.
    const offenders = FILES.flatMap(({ path, source }) =>
      rules(source)
        .filter(({ selector }) => /::(before|after)$/.test(selector))
        .filter(({ body }) => {
          const fullWidth = (/left:\s*0;/.test(body) && /right:\s*0;/.test(body)) || /inset:\s*0 0 auto/.test(body);
          return fullWidth && /height:\s*[1-8]px/.test(body);
        })
        .filter(({ body }) => /gradient/.test(body))
        .map(({ selector }) => `${path}: ${selector}`),
    );
    expect(offenders).toEqual([]);
  });
});
