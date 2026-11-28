import { describe, expect, it } from "vitest";
import { COUNTRIES, normaliseCountry } from "../countries";

describe("normaliseCountry", () => {
  it("makes spellings of one place the same", () => {
    for (const v of ["nigeria", "Nigeria", " NIGERIA ", "NG"]) expect(normaliseCountry(v)).toBe("Nigeria");
    expect(normaliseCountry("USA")).toBe("United States");
    expect(normaliseCountry("turkey")).toBe("Türkiye");
    expect(normaliseCountry("cote d'ivoire")).toBe("Côte d'Ivoire");
  });
  it("keeps what it doesn't recognise, and treats blank as nothing", () => {
    expect(normaliseCountry("Atlantis")).toBe("Atlantis");
    expect(normaliseCountry("  ")).toBeNull();
    expect(normaliseCountry(null)).toBeNull();
  });
  it("has no duplicates", () => {
    expect(new Set(COUNTRIES).size).toBe(COUNTRIES.length);
  });
});
