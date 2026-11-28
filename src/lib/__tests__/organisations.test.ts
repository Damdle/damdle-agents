import { describe, expect, it } from "vitest";
import { parseOrganisationParams, slugify } from "../organisations";

describe("slugify", () => {
  it("makes database-valid slugs", () => {
    expect(slugify("Lagos Startup Hub!")).toBe("lagos-startup-hub");
    expect(slugify("  Université Cheikh Anta Diop  ")).toBe("universite-cheikh-anta-diop");
    expect(slugify("A")).toBe("");
    expect(slugify("x".repeat(80)).length).toBe(50);
  });
});

describe("parseOrganisationParams", () => {
  it("keeps known kinds only", () => {
    expect(parseOrganisationParams({ kind: "fund", q: "seed,(x)" })).toEqual({ kind: "fund", q: "seed x", country: undefined });
    expect(parseOrganisationParams({ kind: "cult" }).kind).toBeUndefined();
  });
});
