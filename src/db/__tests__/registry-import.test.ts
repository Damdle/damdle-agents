import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./harness";

/** Importing registry entries: server only, capped per domain, behind a site's own listing, and gone on opt-out. */
let db: PGlite;

async function asRole<T = Record<string, unknown>>(role: "anon" | "service_role", sql: string, params: unknown[] = []) {
  await db.exec(`set role ${role}`);
  try {
    return (await db.query<T>(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}
const svc = <T = Record<string, unknown>>(sql: string, params: unknown[] = []) => asRole<T>("service_role", sql, params);
const tool = (n: number, domain = "example.org") => ({ external_name: `org.example/t${n}`, name: `Tool ${n}`, description: "Does something useful.", endpoint: `https://${domain}/mcp/${n}`, auth: "unknown" });
const load = (tools: unknown[], removed: string[] = []) => svc<{ import_registry_tools: number }>("select public.import_registry_tools($1::jsonb, $2)", [JSON.stringify(tools), removed]).then((r) => r[0].import_registry_tools);
const names = () => asRole<{ name: string; origin: string }>("anon", "select name, origin from public.search_tools('', null, null, 50, 0) order by name");

beforeAll(async () => {
  db = (await createTestDb()).db;
});
afterAll(async () => {
  await db.close();
});

describe("registry import", () => {
  it("is for the server only and keeps at most five from one name", async () => {
    await expect(asRole("anon", "select public.import_registry_tools('[]'::jsonb)")).rejects.toThrow(/permission denied/);
    await expect(asRole("anon", "select * from public.agent_import_state")).rejects.toThrow(/permission denied/);
    expect(await load([1, 2, 3, 4, 5, 6, 7].map((n) => tool(n)))).toBe(5);
    expect((await names()).every((t) => t.origin === "mcp_registry")).toBe(true);
  });

  it("updates and removes by name, and skips a bad entry without losing the rest", async () => {
    await load([{ ...tool(1), name: "Renamed" }, { ...tool(2), description: "short" }], ["org.example/t5"]);
    expect((await names()).map((t) => t.name)).toEqual(["Renamed", "Tool 2", "Tool 3", "Tool 4"]);
  });

  it("gives way to a site's own descriptor", async () => {
    await svc("select public.index_tools($1, $2::jsonb)", ["https://example.org/.well-known/damdle-tools.json", JSON.stringify([{ name: "Own words", description: "The site says this itself.", protocol: "mcp", endpoint: "https://example.org/mcp/3" }])]);
    await load([tool(3)]);
    const listed = await names();
    expect(listed.filter((t) => t.name === "Tool 3")).toEqual([]);
    expect(listed.find((t) => t.name === "Own words")?.origin).toBe("site");
  });

  it("removes everything from a host that opts out, and does not bring it back", async () => {
    await svc("select public.opt_out_tool_host('example.org')");
    expect(await names()).toEqual([]);
    expect(await load([tool(1)])).toBe(0);
  });
});
