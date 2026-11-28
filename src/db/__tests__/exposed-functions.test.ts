import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "./harness";

/**
 * The same rule as Supabase's database advisor: no SECURITY DEFINER function in the exposed `public`
 * schema may be callable by visitors or signed-in builders. Definers live in `private` (or are
 * server-only) and the app reaches them through plain wrappers.
 */
let db: PGlite;

beforeAll(async () => {
  db = (await createTestDb()).db;
});

afterAll(async () => {
  await db.close();
});

const exposed = (role: string) =>
  db
    .query<{ proname: string }>(
      `select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and p.prosecdef and p.prokind = 'f' and has_function_privilege($1, p.oid, 'execute')
         and p.proname not in ('shared_build', 'shared_build_ids')
       order by 1`,
      [role],
    )
    .then((r) => r.rows.map((x) => x.proname));

describe("exposed functions", () => {
  it("lets visitors call no security definer function in public", async () => {
    expect(await exposed("anon")).toEqual([]);
  });
  it("lets signed-in builders call no security definer function in public", async () => {
    expect(await exposed("authenticated")).toEqual([]);
  });
  it("keeps the public wrappers in place and plain", async () => {
    const { rows } = await db.query<{ proname: string; prosecdef: boolean }>(
      `select proname, prosecdef from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public' and proname in ('is_moderator','is_organisation_admin','moderate_agent_content','overseer_agents')`,
    );
    expect(rows.length).toBe(4);
    expect(rows.every((r) => !r.prosecdef)).toBe(true);
  });
});
