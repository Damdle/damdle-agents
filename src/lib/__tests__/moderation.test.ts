import { describe, expect, it } from "vitest";
import { staleCutoff } from "../moderation";

describe("staleCutoff", () => {
  it("counts back the given number of days", () => {
    expect(staleCutoff(new Date("2026-11-03T00:00:00Z"), 180)).toBe("2026-05-07T00:00:00.000Z");
  });
});
