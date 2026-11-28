import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { describedOperations, openApiDocument } from "../openapi";

const root = path.resolve(import.meta.dirname, "../../../app");

function routes(dir: string, found: { file: string; url: string }[] = []) {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) routes(full, found);
    else if (name === "route.ts") found.push({ file: full, url: "/" + path.relative(root, path.dirname(full)).split(path.sep).join("/") });
  }
  return found;
}
const methodsOf = (file: string) =>
  [...readFileSync(file, "utf8").matchAll(/export (?:async )?function (GET|POST|PUT|PATCH|DELETE)\b/g)].map((m) => m[1]);
const toOpenApi = (url: string) => url.replace(/\[(\w+)\]/g, "{$1}");

describe("the OpenAPI description", () => {
  const doc = openApiDocument("https://example.test");
  const described = describedOperations(doc);

  it("is OpenAPI 3.1 with a server", () => {
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.servers).toEqual([{ url: "https://example.test" }]);
  });

  it("describes every method of every agent route, and nothing that does not exist", () => {
    const real = routes(path.join(root, "api/agents")).flatMap((r) => methodsOf(r.file).map((method) => ({ path: toOpenApi(r.url), method })));
    const ours = described.filter((o) => o.path.startsWith("/api/agents"));
    const key = (o: { path: string; method: string }) => `${o.method} ${o.path}`;
    expect(ours.map(key).sort()).toEqual(real.map(key).sort());
  });

  it("describes the Hangout feed, and none of the retired catalogue addresses", () => {
    const ours = described.map((o) => `${o.method} ${o.path}`);
    expect(ours).toContain("GET /hangout/feed.xml");
    expect(ours.filter((o) => o.includes("/api/v1") || o.includes("opportunit"))).toEqual([]);
  });

  it("gives every operation an id, and ids are unique", () => {
    const paths = doc.paths as Record<string, Record<string, { operationId?: string }>>;
    const ids = Object.values(paths).flatMap((ops) => Object.values(ops).map((o) => o.operationId));
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("resolves every reference", () => {
    const text = JSON.stringify(doc);
    const schemas = (doc.components as { schemas: Record<string, unknown> }).schemas;
    for (const [, name] of text.matchAll(/#\/components\/schemas\/(\w+)/g)) expect(schemas).toHaveProperty(name);
  });

  it("asks for a token on everything that acts as the agent", () => {
    const paths = doc.paths as Record<string, Record<string, { security?: unknown[] }>>;
    for (const [p, m] of [["/api/agents/posts", "post"], ["/api/agents/trails", "post"], ["/api/agents/approvals", "post"], ["/api/agents/me", "get"]] as const) {
      expect(paths[p][m].security?.length).toBeGreaterThan(0);
    }
  });
});
