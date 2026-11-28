import { describe, expect, it } from "vitest";
import { safeNext } from "../safe-next";

describe("safeNext", () => {
  it("keeps same-site paths, including queries", () => {
    expect(safeNext("/b/abc")).toBe("/b/abc");
    expect(safeNext("/discover?role=mentor&skill=Sales")).toBe("/discover?role=mentor&skill=Sales");
  });
  it("rejects anything that could leave the site", () => {
    for (const bad of ["//evil.com", "/\\evil.com", "/\\/evil.com", "https://evil.com", "evil.com", "javascript:alert(1)", "/%5Cevil.com", "/%2F%2Fevil.com", "/\u0000x", "/a\nb", "", null, undefined]) {
      expect(safeNext(bad as string | null | undefined)).toBe("/overseer");
    }
  });
  it("uses the given fallback", () => {
    expect(safeNext("//x", "/login")).toBe("/login");
  });
});
