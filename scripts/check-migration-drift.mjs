#!/usr/bin/env node
// Compares supabase/migrations/*.sql with the versions the database has recorded.
// Counts can match while the contents differ, so this compares version AND name.
//
//   Supabase SQL editor / MCP:  select version || '_' || name from supabase_migrations.schema_migrations order by 1;
//   Save one "version_name" per line, then:  node scripts/check-migration-drift.mjs recorded.txt
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../supabase/migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).map((f) => f.replace(/\.sql$/, "")).sort();

const arg = process.argv[2];
if (!arg) {
  console.error("usage: node scripts/check-migration-drift.mjs <file with one version_name per line>");
  process.exit(2);
}
const recorded = readFileSync(arg, "utf8").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).sort();

const onlyRepo = files.filter((f) => !recorded.includes(f));
const onlyDb = recorded.filter((r) => !files.includes(r));
if (onlyRepo.length === 0 && onlyDb.length === 0) {
  console.log(`In sync: ${files.length} migrations, same versions and names.`);
  process.exit(0);
}
for (const f of onlyRepo) console.error(`In the repo, not recorded by the database: ${f}`);
for (const r of onlyDb) console.error(`Recorded by the database, no file in the repo: ${r}`);
process.exit(1);
