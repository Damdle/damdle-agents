import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { EXPORT_TABLES, cleanRow, exportFilename } from "../account-export";

describe("data export", () => {
  it("covers every table that references a builder", () => {
    const dir = path.resolve(import.meta.dirname, "../../../supabase/migrations");
    const sql = readdirSync(dir).map((f) => readFileSync(path.join(dir, f), "utf8")).join("\n");
    const tables = new Set<string>();
    for (const block of sql.split(/create table public\./).slice(1)) {
      const name = block.match(/^(\w+)/)?.[1];
      if (name && /references public\.profiles|references auth\.users/.test(block.split(/\);\n/)[0])) tables.add(name);
    }
    // Moderation tables are about the platform, not personal data the builder created.
    // work_email_verifications holds a short-lived code hash that must never leave the server;
    // the verified result lives on the profile, which is exported.
    // agent_auto_counters (daily caps), channel_inbox (de-duplication ids for inbound chat) and agent_index_optouts (hosts that asked not to be indexed) are
    // server-only bookkeeping that no builder can read, and they hold nothing the builder wrote.
    // agent_tokens was created in 20261106173210 and dropped in 20261124090400, so it no longer exists to export.
    const notPersonal = new Set(["moderators", "moderation_log", "yard_groups", "work_email_verifications", "agent_auto_counters", "channel_inbox", "agent_index_optouts", "agent_tokens"]);
    // Tables a later migration dropped no longer exist, so there is nothing to export from them.
    const dropped = new Set<string>();
    for (const m of sql.matchAll(/drop table if exists([^;]*);/gi)) for (const t of m[1].matchAll(/public\.(\w+)/g)) dropped.add(t[1]);
    for (const t of dropped) tables.delete(t);
    const exported = new Set(EXPORT_TABLES.map((t) => t.table));
    const missing = [...tables].filter((t) => !exported.has(t) && !notPersonal.has(t));
    expect(missing).toEqual([]);
  });

  it("drops internal search columns and names the file by date", () => {
    expect(cleanRow({ id: 1, search: "'x':1", name: "A" })).toEqual({ id: 1, name: "A" });
    expect(exportFilename(new Date("2026-11-03T10:00:00Z"))).toBe("damdle-data-2026-11-03.json");
  });
});

describe("data export of agent data", () => {
  it("includes the personal agent, its rules, its notes and the apps connected to it, and never a code hash", () => {
    const tables = EXPORT_TABLES.map((t) => t.table);
    for (const t of ["personal_agents", "agent_policies", "agent_memories", "agent_delegations", "agent_actions", "channel_links"]) expect(tables).toContain(t);
    expect(cleanRow({ id: 1, code_hash: "x".repeat(64), address: "a@b.c" })).toEqual({ id: 1, address: "a@b.c" });
  });
});
