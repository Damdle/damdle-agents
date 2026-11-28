import { describe, expect, it } from "vitest";
import { safeHref } from "../safe-href";

describe("safeHref", () => {
  it("passes http and https", () => {
    expect(safeHref("https://example.org/a?b=1")).toBe("https://example.org/a?b=1");
    expect(safeHref("http://example.org")).toBe("http://example.org");
  });
  it("neutralises everything else", () => {
    for (const bad of ["javascript:alert(1)", "JaVaScRiPt:alert(1)", "data:text/html,<script>", "vbscript:x", "//evil.com", "/relative", "https://a b", "", null, undefined]) {
      expect(safeHref(bad as string | null | undefined)).toBe("#");
    }
  });
});
