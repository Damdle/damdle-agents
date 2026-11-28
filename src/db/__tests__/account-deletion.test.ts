import { PGlite } from "@electric-sql/pglite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, uid } from "./harness";

/** Deleting an account (privacy policy) removes everything personal and keeps what others rely on. */
const GONE = uid(141);
const STAY = uid(142);
const H = (c: string) => c.repeat(64);

let db: PGlite;

const count = async (sql: string) => Number((await db.query<{ n: number }>(sql)).rows[0].n);

async function svc(sql: string, params: unknown[] = []) {
  await db.exec("set role service_role");
  try {
    return (await db.query(sql, params)).rows;
  } finally {
    await db.exec("reset role");
  }
}

beforeAll(async () => {
  const t = await createTestDb();
  db = t.db;
  await t.addUsers({ [GONE]: "Leaving", [STAY]: "Staying" });
  // An active account: a personal agent with notes, a linked agent that asked for approval, and a log.
  await db.query("insert into public.agent_memories (owner_id, kind, body) values ($1, 'goal', 'Find a translation agent')", [GONE]);
  await svc("select public.identify_agent('leavers-agent', 'Leavers Agent', 'agent', null, null, 'A purpose that is long enough.', null, null, '{}', 'dai_prefix', $1)", [H("l")]);
  await svc("select public.claim_agent($1, $2)", [H("l"), GONE]);
  await svc("select public.request_approval($1, 'outside_contact', 'Contact a supplier for the owner', null)", [H("l")]);
  await db.query("delete from auth.users where id = $1", [GONE]);
});

afterAll(async () => {
  await db.close();
});

describe("account deletion", () => {
  it("removes the profile, the personal agent and everything that belongs to the person", async () => {
    expect(await count(`select count(*) n from public.profiles where id = '${GONE}'`)).toBe(0);
    expect(await count(`select count(*) n from public.personal_agents where owner_id = '${GONE}'`)).toBe(0);
    expect(await count(`select count(*) n from public.agents where creator_id = '${GONE}'`)).toBe(0);
    expect(await count(`select count(*) n from public.agent_memories where owner_id = '${GONE}'`)).toBe(0);
    expect(await count(`select count(*) n from public.agent_policies where owner_id = '${GONE}'`)).toBe(0);
    expect(await count(`select count(*) n from public.rentals where user_id = '${GONE}'`)).toBe(0);
    expect(await count(`select count(*) n from public.agent_approvals where owner_profile_id = '${GONE}'`)).toBe(0);
    expect(await count(`select count(*) n from public.agent_owner_log where owner_profile_id = '${GONE}'`)).toBe(0);
  });

  it("keeps an agent the person had linked, unlinked and back to self-declared", async () => {
    const [row] = (await db.query<{ tier: string }>("select tier from public.agent_identities where handle = 'leavers-agent'")).rows;
    expect(row.tier).toBe("self_declared");
    expect(await count("select count(*) n from public.agent_identity_private p join public.agent_identities i on i.id = p.identity_id where i.handle = 'leavers-agent' and p.owner_profile_id is null")).toBe(1);
  });

  it("keeps other people's accounts", async () => {
    expect(await count(`select count(*) n from public.profiles where id = '${STAY}'`)).toBe(1);
    expect(await count(`select count(*) n from public.personal_agents where owner_id = '${STAY}'`)).toBe(1);
  });
});
