import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const dir = path.resolve(import.meta.dirname, "../../../supabase/migrations");
const files = readdirSync(dir).filter((f) => f.endsWith(".sql")).sort();

describe("migration files", () => {
  it("are named <14-digit version>_<snake_case name>.sql", () => {
    for (const f of files) expect(f, f).toMatch(/^\d{14}_[a-z0-9_]+\.sql$/);
  });

  it("have unique versions and names, so the database record can match them exactly", () => {
    const versions = files.map((f) => f.slice(0, 14));
    const names = files.map((f) => f.slice(15));
    expect(new Set(versions).size).toBe(versions.length);
    expect(new Set(names).size).toBe(names.length);
  });
});
