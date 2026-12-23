import { describe, it, expect } from "vitest";
import {
  parseClipboardItemText,
  detectGameFromItemText,
  itemFromLiveListing,
  computeRollPct,
  getAffixCaps,
} from "../src/shared/itemTextParser.js";

const SAMPLE_POE2_RARE_RING = `Item Class: Rings
Rarity: Rare
Woe Grip
Prismatic Ring
--------
Requirements:
Level: 54
--------
Item Level: 81
--------
+8% to all Elemental Resistances (implicit)
--------
13% increased Rarity of Items found
+16% to all Elemental Resistances
+32% to Lightning Resistance
+64 to maximum Life`;

const SAMPLE_POE2_TABLET = `Item Class: Tablets
Rarity: Unique
Wraeclast Besieged
Breach Tablet
--------
Item Level: 81
--------
Area contains an additional Breach`;

const SAMPLE_POE1_RARE_BOOTS = `Item Class: Boots
Rarity: Rare
Gale Stride
Sorcerer Boots
--------
Energy Shield: 84 (augmented)
--------
Requirements:
Level: 67
Int: 123
--------
Sockets: B-B-B-B
--------
Item Level: 84
--------
+72 to maximum Life
30% increased Movement Speed
+42% to Fire Resistance
+38% to Cold Resistance`;

describe("itemTextParser", () => {
  it("parses PoE 2 Rare Ring clipboard text with implicit/explicit mods and rolls", () => {
    const parsed = parseClipboardItemText(SAMPLE_POE2_RARE_RING);
    expect(parsed).not.toBeNull();
    expect(parsed.itemClass).toBe("Rings");
    expect(parsed.rarity).toBe("Rare");
    expect(parsed.name).toBe("Woe Grip");
    expect(parsed.baseType).toBe("Prismatic Ring");
    expect(parsed.ilvl).toBe(81);
    expect(parsed.reqLevel).toBe(54);
    expect(parsed.implicitMods).toEqual(["+8% to all Elemental Resistances"]);
    expect(parsed.explicitMods).toEqual([
      "13% increased Rarity of Items found",
      "+16% to all Elemental Resistances",
      "+32% to Lightning Resistance",
      "+64 to maximum Life",
    ]);
    expect(parsed.totalEleRes).toBe(104);
    expect(parsed.maxLife).toBe(64);
    expect(parsed.rarityFind).toBe(13);
  });

  it("parses PoE 2 Unique Tablet and detects game as poe2", () => {
    const parsed = parseClipboardItemText(SAMPLE_POE2_TABLET);
    expect(parsed.rarity).toBe("Unique");
    expect(parsed.name).toBe("Wraeclast Besieged");
    expect(parsed.baseType).toBe("Breach Tablet");
    expect(detectGameFromItemText(SAMPLE_POE2_TABLET)).toBe("poe2");
  });

  it("parses PoE 1 Rare Boots with colored sockets and detects game as poe1", () => {
    const parsed = parseClipboardItemText(SAMPLE_POE1_RARE_BOOTS);
    expect(parsed.itemClass).toBe("Boots");
    expect(parsed.moveSpeed).toBe(30);
    expect(parsed.totalEleRes).toBe(80);
    expect(parsed.maxLife).toBe(72);
    expect(detectGameFromItemText(SAMPLE_POE1_RARE_BOOTS)).toBe("poe1");
  });

  it("returns null for non-PoE clipboard text", () => {
    expect(parseClipboardItemText("")).toBeNull();
    expect(parseClipboardItemText("hello world")).toBeNull();
  });

  it("converts a Live Feed listing object into unified price-check item shape", () => {
    const converted = itemFromLiveListing({
      itemTitle: "Woe Grip Prismatic Ring",
      frameType: 2,
      ilvl: 81,
      game: "poe2",
      priceAmount: 5,
      priceCurrency: "chaos",
      emptyPrefixes: 2,
      emptySuffixes: 1,
      mods: ["+16% to all Elemental Resistances", "+32% to Lightning Resistance"],
    });
    expect(converted.rarity).toBe("Rare");
    expect(converted.totalEleRes).toBe(80);
    expect(converted.listedPriceAmount).toBe(5);
    expect(converted.listedPriceCurrency).toBe("chaos");
    expect(converted.emptyPrefixes).toBe(2);
  });

  it("detects PoE 2 Magic Tablet (singular Item Class: Tablet) as poe2", () => {
    const raw = `Item Class: Tablet
Rarity: Magic
Bountiful Ritual Tablet of the Dogma
--------
Item Level: 80
--------
10% increased Quantity of Items found in your Maps`;
    const parsed = parseClipboardItemText(raw);
    expect(parsed.detectedGame).toBe("poe2");
    expect(parsed.rarity).toBe("Magic");
    expect(parsed.itemClass).toBe("Tablet");
  });

  it("calculates weapon pDPS, eDPS, and totalDPS from clipboard text", () => {
    const raw = `Item Class: Bows
Rarity: Rare
Havoc Mark
Expert Dualstring Bow
--------
Physical Damage: 100-200 (augmented)
Elemental Damage: 40-60 (augmented), 20-40 (augmented)
Critical Hit Chance: 6.50%
Attacks per Second: 1.50 (augmented)
--------
Item Level: 82`;
    const parsed = parseClipboardItemText(raw);
    expect(parsed.weaponDps).not.toBeNull();
    expect(parsed.weaponDps.pDps).toBe(225);
    expect(parsed.weaponDps.eDps).toBe(120);
    expect(parsed.weaponDps.totalDps).toBe(345);
    expect(parsed.weaponDps.aps).toBe(1.5);
  });

  it("flags dangerous Waystone / Map modifiers", () => {
    const raw = `Item Class: Waystones
Rarity: Rare
Blighted Path
Waystone (Tier 15)
--------
Item Level: 82
--------
Monsters reflect 18% of Elemental Damage
Players cannot Regenerate Life, Mana or Energy Shield
-12% maximum Player Resistances
Monsters deal 45% extra Physical Damage as Chaos`;
    const parsed = parseClipboardItemText(raw);
    expect(parsed.dangerousMods.length).toBeGreaterThanOrEqual(3);
    expect(parsed.dangerousMods.some(d => /reflect/i.test(d))).toBe(true);
    expect(parsed.dangerousMods.some(d => /regen/i.test(d))).toBe(true);
    expect(parsed.dangerousMods.some(d => /max.*res/i.test(d))).toBe(true);
  });

  it("extracts per-mod Prefix/Suffix tiers (P1/S2) from Ctrl+Alt+C clipboard text", () => {
    const raw = `Item Class: Gloves
Rarity: Rare
Opulent Gloves
Expert Intricate Gloves
--------
Item Level: 73
--------
{ Prefix Modifier "Athlete's" (Tier: 3) — Life }
+102 to maximum Life
{ Suffix Modifier "of the Drake" (Tier: 2) — Elemental, Fire, Resistance }
+42% to Fire Resistance`;
    const parsed = parseClipboardItemText(raw);
    expect(parsed.emptyPrefixes).toBe(2);
    expect(parsed.emptySuffixes).toBe(2);
    expect(parsed.modTiers["+102 to maximum Life"]).toBe("P3");
    expect(parsed.modTiers["+42% to Fire Resistance"]).toBe("S2");
  });

  it("cleans PoE 2 Ctrl+Alt+C bracket markup and multi-range roll parentheses", () => {
    const raw = `Item Class: Rings
Rarity: Rare
Golem Eye
Ruby Ring
--------
Requirements:
Level: 65
--------
Item Level: 82
--------
{ Implicit Modifier — Elemental, Fire, Resistance }
+22(20-30)% to [Resistances|Fire Resistance] (implicit)
--------
{ Prefix Modifier "Glinting" (Tier: 4) — Damage, Physical, Attack }
Adds 8(6-9) to 17(14-18) [Physical|Physical] Damage to [Attack|Attacks]
{ Suffix Modifier "of the Rainbow" (Tier: 1) — Elemental, Resistance }
+14(12-16)% to all [Elemental|Elemental] [Resistances|Resistances]
{ Suffix Modifier "of the Tempest" (Tier: 2) — Elemental, Lightning, Resistance }
+34(31-35)% to [Resistances|Lightning Resistance]`;

    const parsed = parseClipboardItemText(raw);
    expect(parsed.implicitMods).toEqual(["+22% to Fire Resistance"]);
    expect(parsed.explicitMods).toEqual([
      "Adds 8 to 17 Physical Damage to Attacks",
      "+14% to all Elemental Resistances",
      "+34% to Lightning Resistance",
    ]);
    expect(parsed.modTiers["Adds 8 to 17 Physical Damage to Attacks"]).toBe("P4");
    expect(parsed.modTiers["+14% to all Elemental Resistances"]).toBe("S1");
    expect(parsed.modTiers["+34% to Lightning Resistance"]).toBe("S2");
    expect(parsed.modRollRanges["+22% to Fire Resistance"]).toBe("(20-30)");
    expect(parsed.modRollRanges["Adds 8 to 17 Physical Damage to Attacks"]).toBe("(6-9 / 14-18)");
    expect(parsed.modRollRanges["+14% to all Elemental Resistances"]).toBe("(12-16)");
    expect(parsed.modRollRanges["+34% to Lightning Resistance"]).toBe("(31-35)");
    expect(parsed.totalEleRes).toBe(98);
  });

  it("tags lines under { Implicit Modifier } header as implicit even without (implicit) suffix", () => {
    const raw = `Item Class: Tablet
Rarity: Normal
Ritual Tablet
--------
Item Level: 70
--------
{ Implicit Modifier }
Adds Ritual Altars to a Map
10 uses remaining
--------
Can be used in a personal Map Device to add modifiers to a Map.`;
    const parsed = parseClipboardItemText(raw);
    expect(parsed.implicitMods).toContain("Adds Ritual Altars to a Map");
    expect(parsed.implicitMods).toContain("10 uses remaining");
  });

  it("parses Expedition Logbooks with area level, factions, and remnant hazard warnings", () => {
    const raw = `Item Class: Expedition Logbooks
Rarity: Rare
Blighted Canyon
Expedition Logbook
--------
Area Level: 81
--------
Item Level: 83
--------
Forest Ruins
Knights of the Sun
Area contains an additional Underground Area (implicit)
12% increased number of Explosives (implicit)
--------
Monsters are Immune to Fire Damage
Monsters have Culling Strike
Hits ignore Armour
Monsters cannot be Frozen
Damage cannot be Leeched from Monsters
--------
Take this item to Dannig in your Hideout to open portals to an expedition.`;

    const parsed = parseClipboardItemText(raw);
    expect(parsed).not.toBeNull();
    expect(parsed.isExpedition).toBe(true);
    expect(parsed.areaLevel).toBe(81);
    expect(parsed.ilvl).toBe(83);
    expect(parsed.expeditionFactions).toEqual(["Knights of the Sun"]);
    expect(parsed.explicitMods.some(m => /^Area Level:/i.test(m))).toBe(false);
    expect(parsed.explicitMods.some(m => /^Take this item to/i.test(m))).toBe(false);
    expect(parsed.expeditionWarnings).toEqual(
      expect.arrayContaining([
        "Immune: Fire",
        "Culling Strike",
        "Overwhelm Armour",
        "Cannot Be Frozen",
        "Cannot Leech",
      ])
    );
  });

  it("parses PoE 2 Expedition Precursor Tablets and Expedition Artifacts/Coinage cleanly", () => {
    const tabletRaw = `Item Class: Tablets
Rarity: Magic
Bountiful Expedition Precursor Tablet of the Sun
--------
Item Level: 81
--------
{ Implicit Modifier }
10 uses remaining
Area contains an Expedition`;
    const tablet = parseClipboardItemText(tabletRaw);
    expect(tablet.detectedGame).toBe("poe2");
    expect(tablet.isExpedition).toBe(true);

    const artifactRaw = `Item Class: Stackable Currency
Rarity: Currency
Sun Artifact
--------
Stack Size: 120/5000
--------
Right click this item to use it with Dannig.`;
    const artifact = parseClipboardItemText(artifactRaw);
    expect(artifact.isExpedition).toBe(true);
    expect(artifact.isExpeditionCurrency).toBe(true);
    expect(artifact.baseType).toBe("Sun Artifact");
    expect(artifact.explicitMods).toEqual([]);
  });

  it("detects Expedition Remnant build-bricking hazards including immunities and crit/stun locks", () => {
    const raw = `Expedition Remnant
--------
Monsters are Immune to Physical Damage
Monsters are Immune to Chaos Damage
Monsters cannot be Critically Struck
Monsters cannot be Stunned
Monsters Penetrate 20% of Elemental Resistances`;
    const parsed = parseClipboardItemText(raw);
    expect(parsed).not.toBeNull();
    expect(parsed.expeditionWarnings).toEqual(
      expect.arrayContaining([
        "Immune: Physical",
        "Immune: Chaos",
        "No Crit / Crit Immune",
        "Cannot Be Stunned",
        "Ignore/Penetrate Res",
      ])
    );
  });

  it("computes roll quality percentile (0-100) including min===max and multi-ranges", () => {
    expect(computeRollPct(40, "(35-45)")).toBe(50);
    expect(computeRollPct(45, "(35-45)")).toBe(100);
    expect(computeRollPct(35, "(35-45)")).toBe(0);
    expect(computeRollPct(10, "(10-10)")).toBe(100);
    expect(computeRollPct(99, "(35-45)")).toBe(100);
    expect(computeRollPct(1, "(35-45)")).toBe(0);

    const raw = `Item Class: Rings
Rarity: Rare
Golem Eye
Ruby Ring
--------
Item Level: 81
--------
{ Suffix Modifier "of the Phoenix" (Tier: 1) }
+44(35-45)% to Fire Resistance`;
    const parsed = parseClipboardItemText(raw);
    expect(parsed.modRollPcts["+44% to Fire Resistance"]).toBe(90);
  });

  it("applies 2P/2S affix caps for Jewels and Tablets and suppresses open slots on corrupted/mirrored/sanctified items", () => {
    expect(getAffixCaps("Jewels", "Rare")).toEqual({ maxP: 2, maxS: 2 });
    expect(getAffixCaps("Tablets", "Rare")).toEqual({ maxP: 2, maxS: 2 });
    expect(getAffixCaps("Rings", "Rare")).toEqual({ maxP: 3, maxS: 3 });
    expect(getAffixCaps("Rings", "Magic")).toEqual({ maxP: 1, maxS: 1 });

    const rareJewel = parseClipboardItemText(`Item Class: Jewels
Rarity: Rare
Foe Shard
Ruby
--------
Item Level: 80
--------
{ Prefix Modifier "Bloodthirsty" (Tier: 1) }
10% increased Attack Damage
{ Suffix Modifier "of Zeal" (Tier: 1) }
5% increased Attack Speed`);
    expect(rareJewel.emptyPrefixes).toBe(1);
    expect(rareJewel.emptySuffixes).toBe(1);

    const corruptedRing = parseClipboardItemText(`Item Class: Rings
Rarity: Rare
Doom Band
Ruby Ring
--------
Item Level: 80
--------
{ Prefix Modifier "Vigorous" (Tier: 1) }
+80 to maximum Life
--------
Corrupted`);
    expect(corruptedRing.corrupted).toBe(true);
    expect(corruptedRing.emptyPrefixes).toBe(0);
    expect(corruptedRing.emptySuffixes).toBe(0);

    const mirroredRing = parseClipboardItemText(`Item Class: Rings
Rarity: Rare
Mirror Band
Ruby Ring
--------
Item Level: 80
--------
{ Prefix Modifier "Vigorous" (Tier: 1) }
+80 to maximum Life
--------
Mirrored`);
    expect(mirroredRing.mirrored).toBe(true);
    expect(mirroredRing.emptyPrefixes).toBe(0);
    expect(mirroredRing.emptySuffixes).toBe(0);

    const sanctifiedRing = parseClipboardItemText(`Item Class: Rings
Rarity: Rare
Holy Band
Ruby Ring
--------
Item Level: 80
--------
{ Prefix Modifier "Vigorous" (Tier: 1) }
+80 to maximum Life
--------
Sanctified`);
    expect(sanctifiedRing.sanctified).toBe(true);
    expect(sanctifiedRing.emptyPrefixes).toBe(0);
    expect(sanctifiedRing.emptySuffixes).toBe(0);
  });

  it("parses PoE 2 and PoE 1 Currency/Stackable items with stackSize and isCurrency", () => {
    const poe2Currency = parseClipboardItemText(`Item Class: Stackable Currency
Rarity: Currency
Exalted Orb
--------
Stack Size: 12/20
--------
Augments a rare item with a new random modifier`);
    expect(poe2Currency).not.toBeNull();
    expect(poe2Currency.rarity).toBe("Currency");
    expect(poe2Currency.isCurrency).toBe(true);
    expect(poe2Currency.itemName).toBe("Exalted Orb");
    expect(poe2Currency.baseType).toBe("Exalted Orb");
    expect(poe2Currency.stackSize).toBe(12);
    expect(poe2Currency.stackMax).toBe(20);

    const poe1Divine = parseClipboardItemText(`Item Class: Stackable Currency
Rarity: Currency
Divine Orb
--------
Stack Size: 3/20
--------
Randomises the values of the random modifiers on an item`);
    expect(poe1Divine.isCurrency).toBe(true);
    expect(poe1Divine.itemName).toBe("Divine Orb");
    expect(poe1Divine.stackSize).toBe(3);
    expect(poe1Divine.stackMax).toBe(20);

    const rune = parseClipboardItemText(`Item Class: Socketable
Rarity: Currency
Iron Rune
--------
Stack Size: 5/10`);
    expect(rune.isCurrency).toBe(true);
    expect(rune.stackSize).toBe(5);
    expect(rune.stackMax).toBe(10);
  });
});
