import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

// Cloudflare Workers Builds is the only automatic deploy path. The GitHub
// repository_dispatch path (Strapi -> /api/revalidate -> Deploy workflow) is
// retired; the Deploy workflow stays as a manual emergency fallback.

const THIS_FILE = fileURLToPath(import.meta.url);
const ROOT = resolve(dirname(THIS_FILE), "../../..");
const read = (rel: string) => readFileSync(join(ROOT, rel), "utf8");

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

// Built from parts so this file does not match its own search.
const OLD_FLOW = new RegExp(["REVALIDATE", "_"].join("") + "|repository" + "_dispatch|cms-" + "revalidate|api/" + "revalidate");

describe("retired GitHub dispatch deploy path", () => {
  it("no longer ships the revalidate endpoint", () => {
    const api = join(ROOT, "src/pages/api");
    const routes = readdirSync(api).filter((name) => /^revalidate\./.test(name));
    expect(routes).toEqual([]);
    expect(existsSync(join(api, "__tests__", "revalidate.test.ts"))).toBe(false);
  });

  it("leaves no reference to the old flow in source, workflows or docs", () => {
    const files = [
      ...walk(join(ROOT, "src")),
      ...walk(join(ROOT, ".github")),
      ...walk(join(ROOT, "docs")),
      join(ROOT, "README.md"),
    ].filter((file) => file !== THIS_FILE);
    const offenders = files.filter((file) => OLD_FLOW.test(readFileSync(file, "utf8"))).map((f) => relative(ROOT, f));
    expect(offenders).toEqual([]);
  });
});

describe("Deploy workflow as a manual fallback", () => {
  const workflow = read(".github/workflows/deploy.yml");
  const triggers = workflow.slice(workflow.indexOf("\non:"), workflow.indexOf("\njobs:"));

  it("only runs when triggered by hand", () => {
    expect(triggers).toMatch(/workflow_dispatch:/);
    expect(triggers).not.toMatch(/\bpush:/);
    expect(triggers).not.toMatch(/repository/);
  });

  it("explains that Workers Builds is the primary path", () => {
    const header = workflow.slice(0, workflow.indexOf("\non:"));
    expect(header).toMatch(/Workers Builds/);
    expect(header).toMatch(/manual/i);
  });

  it("builds strictly before it deploys", () => {
    const steps = workflow.slice(workflow.indexOf("\njobs:"));
    const build = steps.indexOf("run: pnpm build");
    const deploy = steps.indexOf("run: pnpm exec wrangler deploy");
    expect(build).toBeGreaterThan(-1);
    expect(deploy).toBeGreaterThan(build);
    expect(workflow).not.toMatch(/STRAPI_USE_DEV_FALLBACK/);
    expect(workflow).not.toMatch(/continue-on-error/);
  });
});

describe("deployment docs", () => {
  const readme = read("README.md");

  it("describe the Workers Builds flow in both languages", () => {
    expect(readme).toMatch(/Workers Builds/);
    expect(readme).toMatch(/deploy hook/i);
    expect(readme).toMatch(/build guard|CMS_MIN_LISTINGS/i);
    expect(readme).toMatch(/Despliegue/);
  });

  it("contain no hook URL or secret", () => {
    expect(readme).not.toMatch(/https:\/\/api\.cloudflare\.com\/[^\s)]*deploy_hooks/);
    expect(readme).not.toMatch(/workers\/builds\/deploy_hooks\/[A-Za-z0-9-]{8,}/);
  });
});
