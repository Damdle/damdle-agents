import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { scopesOf } from "../external";

const agent = (scopes: string[]) => ({ scopes }) as never;

describe("what a connected app may do", () => {
  it("is the scopes the builder granted, limited to what each agent asks for", () => {
    const s = scopesOf([
      { granted_scopes: ["write:memory", "read:opportunities"], agent: agent(["write:memory", "read:opportunities"]) },
      { granted_scopes: ["read:directory"], agent: agent(["read:directory"]) },
    ] as never);
    expect([...s].sort()).toEqual(["read:directory", "write:memory"]);
  });
  it("is empty with no active agents", () => {
    expect(scopesOf([]).size).toBe(0);
  });
  it("ignores scopes that do not exist", () => {
    expect(scopesOf([{ granted_scopes: ["root:all"], agent: agent(["root:all"]) }] as never).size).toBe(0);
  });
});
