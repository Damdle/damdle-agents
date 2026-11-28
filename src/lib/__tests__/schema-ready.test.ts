import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { REQUIRED_SCHEMA, checkSchema } from "../schema-ready";

/** A stand-in for the server client: columns listed as missing answer with an error. */
const fake = (missing: string[]) =>
  ({
    from: (table: string) => ({
      select: (column: string) => ({ limit: async () => ({ error: missing.includes(`${table}.${column}`) ? { code: "42703" } : null }) }),
    }),
  }) as never;

describe("schema readiness", () => {
  it("is ready when every required column exists", async () => {
    expect(await checkSchema(fake([]))).toEqual({ ready: true, missing: [], migrations: [] });
  });

  it("names what is missing and which migrations to apply, once each", async () => {
    const r = await checkSchema(fake(["personal_agents.agent_id", "agent_policies.owner_id", "agents.paused_at"]));
    expect(r.ready).toBe(false);
    expect(r.missing).toEqual(["personal_agents.agent_id", "agent_policies.owner_id", "agents.paused_at"]);
    expect(r.migrations.sort()).toEqual(["agent_pause_hosted", "personal_agents"]);
  });

  it("only asks for migrations that exist in the repo, so the list cannot rot", () => {
    const dir = path.resolve(import.meta.dirname, "../../../supabase/migrations");
    const names = readdirSync(dir).map((f) => f.replace(/^\d{14}_/, "").replace(/\.sql$/, ""));
    for (const r of REQUIRED_SCHEMA) expect(names, r.migration).toContain(r.migration);
  });

  it("asks for columns that the migrations really create", () => {
    const dir = path.resolve(import.meta.dirname, "../../../supabase/migrations");
    const sql = readdirSync(dir).map((f) => readFileSync(path.join(dir, f), "utf8")).join("\n");
    for (const r of REQUIRED_SCHEMA) expect(sql, `${r.table}.${r.column}`).toContain(r.column);
  });
});
