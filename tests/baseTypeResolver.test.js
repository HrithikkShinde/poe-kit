import { describe, it, expect } from "vitest";
import {
  buildBaseTypeIndex,
  resolveCanonicalBaseType,
} from "../src/shared/baseTypeResolver.js";

const MOCK_ITEMS_GROUPS = [
  {
    id: "maps",
    entries: [
      { type: "Ritual Tablet", text: "Ritual Tablet" },
      { type: "Breach Tablet", text: "Breach Tablet" },
      { type: "Delirium Tablet", text: "Delirium Tablet" },
      { type: "Waystone (Tier 15)", text: "Waystone (Tier 15)" },
    ],
  },
  {
    id: "accessories",
    entries: [
      { type: "Prismatic Ring", text: "Prismatic Ring" },
      { type: "Ring", text: "Ring" },
      { type: "Breach Ring", text: "Breach Ring" },
    ],
  },
  {
    id: "weapons",
    entries: [
      { type: "Dualstring Bow", text: "Dualstring Bow" },
      { type: "Expert Dualstring Bow", text: "Expert Dualstring Bow" },
    ],
  },
];

describe("baseTypeResolver", () => {
  it("resolves exact canonical base type from Magic prefixed/suffixed item names", () => {
    const index = buildBaseTypeIndex(MOCK_ITEMS_GROUPS);
    expect(
      resolveCanonicalBaseType("Bountiful Ritual Tablet of the Dogma", index)
    ).toBe("Ritual Tablet");
    expect(
      resolveCanonicalBaseType("Superior Expert Dualstring Bow of Skill", index)
    ).toBe("Expert Dualstring Bow");
    expect(
      resolveCanonicalBaseType("Healthy Prismatic Ring of the Cloud", index)
    ).toBe("Prismatic Ring");
  });

  it("prefers longest matching base type and returns null when unknown", () => {
    const index = buildBaseTypeIndex(MOCK_ITEMS_GROUPS);
    expect(resolveCanonicalBaseType("Expert Dualstring Bow", index)).toBe(
      "Expert Dualstring Bow"
    );
    expect(resolveCanonicalBaseType("Completely Unknown Widget", index)).toBeNull();
    expect(resolveCanonicalBaseType("", index)).toBeNull();
  });
});
