import { describe, expect, it } from "vitest";
import { inviteRequired, inviteValid } from "../invite";

describe("invite gate", () => {
  it("is off when no codes are set", () => {
    expect(inviteRequired("")).toBe(false);
    expect(inviteValid("anything", "")).toBe(true);
  });
  it("accepts listed codes, ignoring case and spaces", () => {
    expect(inviteRequired("LAGOS30, nairobi")).toBe(true);
    expect(inviteValid(" lagos30 ", "LAGOS30, nairobi")).toBe(true);
    expect(inviteValid("nope", "LAGOS30, nairobi")).toBe(false);
    expect(inviteValid(null, "LAGOS30")).toBe(false);
  });
});
