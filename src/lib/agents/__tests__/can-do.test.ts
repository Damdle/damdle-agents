import { describe, expect, it } from "vitest";
import { canDo } from "../can-do";

describe("what you can do with a listing", () => {
  it("says only what is true", () => {
    const base = { source: "registered", kind: "agent", tier: "self_declared", provider: null } as const;
    expect(canDo(base)).toBe("can_take_tasks");
    expect(canDo({ ...base, kind: "crawler" })).toBe("reads_only");
    expect(canDo({ ...base, source: "discovered" })).toBe("found_on_the_web");
    expect(canDo({ ...base, tier: "verified", provider: "Damdle" })).toBe("hosted_by_damdle");
    expect(canDo({ ...base, provider: "Damdle" })).toBe("can_take_tasks");
  });
});
