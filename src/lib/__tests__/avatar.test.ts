import { describe, expect, it } from "vitest";
import { safeAvatarSrc } from "../avatar";

describe("safeAvatarSrc", () => {
  it("accepts a local image path", () => {
    expect(safeAvatarSrc("/demo/avatars/amara_okafor.webp")).toBe("/demo/avatars/amara_okafor.webp");
  });
  it("rejects remote, protocol-relative, script and empty values", () => {
    for (const bad of ["https://evil.test/a.png", "//evil.test/a.png", "javascript:alert(1)", "/a/../b.png", "/x.svg", "", null, undefined]) {
      expect(safeAvatarSrc(bad)).toBeNull();
    }
  });
});
