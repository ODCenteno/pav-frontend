import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const css = readFileSync(resolve(__dirname, "../menuOverlay.css"), "utf8");
const rule = (selector: string) => {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`))?.[1] ?? "";
};

describe("mobile menu close button", () => {
  it("gives the icon an explicit size so it is visible", () => {
    const icon = rule(".close-icon-svg");
    expect(icon).toMatch(/width:\s*24px/);
    expect(icon).toMatch(/height:\s*24px/);
  });

  it("keeps a touch target of at least 44px", () => {
    const button = rule(".mobile-menu__close-btn");
    expect(button).toMatch(/min-width:\s*44px/);
    expect(button).toMatch(/min-height:\s*44px/);
    expect(button).toMatch(/flex-shrink:\s*0/);
  });

  it("shows a visible keyboard focus indicator", () => {
    expect(rule(".mobile-menu__close-btn:focus-visible")).toMatch(/outline:\s*2px solid/);
  });
});
