import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { pg_trgm } from "@electric-sql/pglite/contrib/pg_trgm";

const BOOTSTRAP = `
    create extension if not exists pg_trgm;
    create schema auth;
    create table auth.users (id uuid primary key, email text, email_confirmed_at timestamptz, raw_user_meta_data jsonb default '{}'::jsonb);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    grant usage on schema public, auth to anon, authenticated, service_role;
    -- Supabase grants these by default; migrations narrow them with RLS and revokes.
    alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
  `;

const migrationsDir = path.resolve(import.meta.dirname, "../../../supabase/migrations");
const cacheDir = path.resolve(import.meta.dirname, "../../../node_modules/.cache/damdle-pglite");

/** A fingerprint of everything a migrated database depends on, so a cached snapshot is never stale. */
function fingerprint(files: string[]) {
  const h = createHash("sha256").update(BOOTSTRAP);
  for (const f of files) h.update(f).update(readFileSync(path.join(migrationsDir, f)));
  return h.digest("hex").slice(0, 24);
}

/**
 * An in-process Postgres running the real migrations, with stand-ins for Supabase's `auth` schema and roles.
 * Applying every migration takes about ten seconds, and every suite needs a fresh database, so the migrated database is saved
 * once as a snapshot and each suite loads it. The snapshot is keyed by the migrations' contents, so a changed migration makes a new one.
 */
export async function createTestDb() {
  const files = readdirSync(migrationsDir).filter((f) => f.endsWith(".sql")).sort();
  const snapshot = path.join(cacheDir, `${fingerprint(files)}.tar`);

  let db: PGlite | null = null;
  if (existsSync(snapshot)) {
    try {
      db = new PGlite({ extensions: { pg_trgm }, loadDataDir: new Blob([readFileSync(snapshot)]) });
      await db.waitReady;
    } catch {
      db = null;
    }
  }
  if (!db) {
    db = new PGlite({ extensions: { pg_trgm } });
    await db.exec(BOOTSTRAP);
    for (const file of files) {
      const sql = readFileSync(path.join(migrationsDir, file), "utf8").replace(/create extension[^;]*;/gi, "");
      await db.exec(sql);
    }
    try {
      const dump = await db.dumpDataDir("none");
      mkdirSync(cacheDir, { recursive: true });
      const tmp = `${snapshot}.${process.pid}.tmp`;
      writeFileSync(tmp, Buffer.from(await dump.arrayBuffer()));
      renameSync(tmp, snapshot);
    } catch {
      // No snapshot this time; the next suite builds the database the slow way.
    }
  }
  const pg = db;

  async function as<T = Record<string, unknown>>(user: string, sql: string, params: unknown[] = []) {
    await pg.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${user}', false);`);
    try {
      return (await pg.query<T>(sql, params)).rows;
    } finally {
      await pg.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
    }
  }

  async function addUsers(users: Record<string, string>) {
    for (const [id, name] of Object.entries(users)) {
      const email = `${name.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@example.com`;
      await pg.query("insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)", [id, email, { full_name: name }]);
    }
  }

  return { db: pg, as, addUsers };
}

export const uid = (n: number) => `00000000-0000-4000-8000-${n.toString(16).padStart(12, "0")}`;
