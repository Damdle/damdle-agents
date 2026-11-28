import { describe, expect, it } from "vitest";
import { ICONS } from "@/components/icons/registry";
import { NAV_ICONS, needIcon, offerIcon, orgIcon, roleIcon, stageIcon } from "@/lib/icon-map";
import { NEEDS, OFFERS, ROLES, STAGES } from "@/lib/taxonomy";
import { ORGANISATION_KINDS } from "@/lib/organisations";

describe("every taxonomy value has its own designed icon", () => {
  const cases: [string, { value: string }[], (v: string) => string][] = [
    ["needs", NEEDS, needIcon], ["offers", OFFERS, offerIcon], ["roles", ROLES, roleIcon], ["stages", STAGES, stageIcon],
    ["organisation kinds", ORGANISATION_KINDS, orgIcon],
  ];
  it.each(cases)("%s", (_, options, icon) => {
    const names = options.map((o) => icon(o.value));
    for (const n of names) expect(ICONS).toHaveProperty(n);
    expect(new Set(names).size).toBe(names.length);
  });
  it("navigation", () => {
    for (const n of Object.values(NAV_ICONS)) expect(ICONS).toHaveProperty(n);
  });
});
