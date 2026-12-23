import { describe, it, expect } from "vitest";
import {
  buildStatIndex,
  matchItemModsToStats,
  buildTradeSearchQuery,
} from "../src/shared/statMatcher.js";
import { parseClipboardItemText } from "../src/shared/itemTextParser.js";

const MOCK_STATS_RESPONSE = [
  {
    id: "explicit",
    entries: [
      { id: "explicit.stat_3299347043", text: "+# to maximum Life" },
      { id: "explicit.stat_1671376347", text: "+#% to Lightning Resistance" },
      { id: "explicit.stat_2901986750", text: "+#% to all Elemental Resistances" },
      { id: "explicit.stat_3917489142", text: "#% increased Rarity of Items found" },
      { id: "explicit.stat_2250533757", text: "#% increased Movement Speed" },
    ],
  },
  {
    id: "implicit",
    entries: [
      { id: "implicit.stat_2901986750", text: "+#% to all Elemental Resistances" },
    ],
  },
  {
    id: "pseudo",
    entries: [
      {
        id: "pseudo.pseudo_total_elemental_resistance",
        text: "+#% total Elemental Resistance",
      },
    ],
  },
];

describe("statMatcher", () => {
  it("matches explicit mods and builds a smart auto-selected trade query", () => {
    const index = buildStatIndex(MOCK_STATS_RESPONSE);
    const item = parseClipboardItemText(`Item Class: Rings
Rarity: Rare
Woe Grip
Prismatic Ring
--------
Item Level: 81
--------
+8% to all Elemental Resistances (implicit)
--------
13% increased Rarity of Items found
+16% to all Elemental Resistances
+32% to Lightning Resistance
+64 to maximum Life`);

    const matched = matchItemModsToStats(item, index);
    expect(matched.length).toBeGreaterThanOrEqual(3);
    expect(matched.some(m => m.statId === "explicit.stat_3299347043" && m.value === 64)).toBe(true);
    expect(matched.some(m => m.statId === "pseudo.pseudo_total_elemental_resistance" && m.value === 104)).toBe(true);

    const query = buildTradeSearchQuery(item, matched, { game: "poe2", relaxFactor: 0.8 });
    expect(query.query.filters.type_filters.filters.category.option).toBe("accessory.ring");
    expect(query.query.stats[0].filters.length).toBeGreaterThan(0);
  });

  it("builds exact name + type query for Unique items", () => {
    const item = parseClipboardItemText(`Item Class: Belts
Rarity: Unique
Ingenuity
Utility Belt
--------
Item Level: 82`);

    const query = buildTradeSearchQuery(item, [], { game: "poe2" });
    expect(query.query.name).toBe("Ingenuity");
    expect(query.query.type).toBe("Utility Belt");
  });

  it("does not send Magic prefix/suffix name as query.type for Magic Tablets", () => {
    const item = parseClipboardItemText(`Item Class: Tablet
Rarity: Magic
Bountiful Ritual Tablet of the Dogma
--------
Item Level: 80`);

    const query = buildTradeSearchQuery(item, [], { game: "poe2" });
    expect(query.query.type).toBeUndefined();
    expect(query.query.filters.type_filters.filters.category.option).toBe(
      "map.tablet"
    );
  });

  it("uses resolvedBaseType as exact query.type when Magic item base is resolved from GGG items data", () => {
    const item = {
      ...parseClipboardItemText(`Item Class: Tablet
Rarity: Magic
Bountiful Ritual Tablet of the Dogma
--------
Item Level: 80`),
      resolvedBaseType: "Ritual Tablet",
      baseTypeResolved: true,
    };

    const query = buildTradeSearchQuery(item, [], { game: "poe2" });
    expect(query.query.type).toBe("Ritual Tablet");
  });

  it("applies property filters (ilvl, rarity, corrupted, ES/DPS), mod max, and trade toolbar filters", () => {
    const item = parseClipboardItemText(`Item Class: Gloves
Rarity: Rare
Opulent Gloves
Expert Intricate Gloves
--------
Energy Shield: 90 (augmented)
--------
Requirements:
Level: 70
--------
Item Level: 73
--------
+102 to maximum Life`);

    const customFilters = [
      { statId: "explicit.stat_3299347043", value: 102, min: 90, max: 120, enabled: true },
    ];

    const query = buildTradeSearchQuery(item, customFilters, {
      game: "poe2",
      customFilters,
      searchOptions: {
        status: "securable",
        currency: "exalted",
        indexed: "1day",
        rarity: "rare",
        corrupted: "false",
        ilvl: { enabled: true, min: 73, max: 82 },
        reqLevel: { enabled: true, min: "", max: 70 },
        equipment: {
          energyShield: { enabled: true, min: 90, max: "" },
        },
      },
    });

    expect(query.query.status.option).toBe("securable");
    expect(query.query.stats[0].filters[0].value).toEqual({ min: 90, max: 120 });
    expect(query.query.filters.trade_filters.filters.price.option).toBe("exalted");
    expect(query.query.filters.trade_filters.filters.indexed.option).toBe("1day");
    expect(query.query.filters.type_filters.filters.rarity.option).toBe("rare");
    expect(query.query.filters.type_filters.filters.ilvl).toEqual({ min: 73, max: 82 });
    expect(query.query.filters.req_filters.filters.lvl).toEqual({ max: 70 });
    expect(query.query.filters.misc_filters.filters.corrupted.option).toBe("false");
    expect(query.query.filters.equipment_filters.filters.es).toEqual({ min: 90 });
  });

  it("matches implicit mods and attaches tier badges (IMP/P3) and roll ranges", () => {
    const index = buildStatIndex(MOCK_STATS_RESPONSE);
    const item = parseClipboardItemText(`Item Class: Rings
Rarity: Rare
Woe Grip
Prismatic Ring
--------
Item Level: 81
--------
+8(7-10)% to all Elemental Resistances (implicit)
--------
{ Prefix Modifier "Athlete's" (Tier: 3) }
+64(60-69) to maximum Life`);

    const matched = matchItemModsToStats(item, index);
    expect(
      matched.some(
        m =>
          m.statId === "implicit.stat_2901986750" &&
          m.tier === "IMP" &&
          m.rollRange === "(7-10)"
      )
    ).toBe(true);
    expect(
      matched.some(
        m =>
          m.statId === "explicit.stat_3299347043" &&
          m.tier === "P3" &&
          m.rollRange === "(60-69)"
      )
    ).toBe(true);
  });

  it("leaves mod filters unchecked by default for Unique items so base price loads immediately", () => {
    const index = buildStatIndex(MOCK_STATS_RESPONSE);
    const item = parseClipboardItemText(`Item Class: Belts
Rarity: Unique
Zerphi's Genesis
Heavy Belt
--------
Item Level: 82
--------
+64 to maximum Life
+32% to Lightning Resistance`);

    const matched = matchItemModsToStats(item, index);
    expect(matched.length).toBeGreaterThan(0);
    expect(matched.every(m => m.enabled === false)).toBe(true);
  });

  it("builds valid trade queries for Magic Expedition Logbooks and Expedition Artifacts", () => {
    const magicLogbook = parseClipboardItemText(`Item Class: Expedition Logbooks
Rarity: Magic
Bountiful Expedition Logbook of the Sun
--------
Area Level: 80`);
    const logbookQuery = buildTradeSearchQuery(magicLogbook, [], { game: "poe2" });
    expect(logbookQuery.query.type).toBeUndefined();
    expect(logbookQuery.query.filters.type_filters.filters.category.option).toBe(
      "map.logbook"
    );

    const artifact = parseClipboardItemText(`Item Class: Stackable Currency
Rarity: Normal
Sun Artifact
--------
Stack Size: 42/5000`);
    const artifactQuery = buildTradeSearchQuery(artifact, [], { game: "poe2" });
    expect(artifactQuery.query.type).toBe("Sun Artifact");
  });

  it("defaults local defense mods to unchecked on armour with top ES/Armour/Evasion but keeps ES enabled on rings", () => {
    const defenseIndex = buildStatIndex([
      {
        id: "explicit",
        entries: [
          { id: "explicit.stat_es_pct", text: "#% increased Energy Shield" },
          { id: "explicit.stat_es_flat", text: "+# to maximum Energy Shield" },
          { id: "explicit.stat_ar_ev", text: "#% increased Armour and Evasion" },
          { id: "explicit.stat_ms", text: "#% increased Movement Speed" },
          { id: "explicit.stat_life", text: "+# to maximum Life" },
        ],
      },
    ]);

    const esBoots = parseClipboardItemText(`Item Class: Boots
Rarity: Rare
Spirit Stride
Expert Silk Slippers
--------
Energy Shield: 287 (augmented)
--------
Item Level: 81
--------
34% increased Energy Shield
+54 to maximum Energy Shield
30% increased Movement Speed`);

    const bootMatches = matchItemModsToStats(esBoots, defenseIndex);
    const esPct = bootMatches.find(m => m.statId === "explicit.stat_es_pct");
    const esFlat = bootMatches.find(m => m.statId === "explicit.stat_es_flat");
    const ms = bootMatches.find(m => m.statId === "explicit.stat_ms");
    expect(esPct).toMatchObject({ enabled: false, isLocalDefense: true });
    expect(esFlat).toMatchObject({ enabled: false, isLocalDefense: true });
    expect(ms).toMatchObject({ enabled: true, isLocalDefense: false });

    const hybridChest = parseClipboardItemText(`Item Class: Body Armours
Rarity: Rare
Vortex Shell
Expert Brigandine
--------
Armour: 420 (augmented)
Evasion Rating: 390 (augmented)
--------
Item Level: 80
--------
60% increased Armour and Evasion
+95 to maximum Life`);

    const chestMatches = matchItemModsToStats(hybridChest, defenseIndex);
    expect(chestMatches.find(m => m.statId === "explicit.stat_ar_ev")).toMatchObject({
      enabled: false,
      isLocalDefense: true,
    });
    expect(chestMatches.find(m => m.statId === "explicit.stat_life")).toMatchObject({
      enabled: true,
    });

    const esRing = parseClipboardItemText(`Item Class: Rings
Rarity: Rare
Mind Loop
Sapphire Ring
--------
Item Level: 80
--------
+54 to maximum Energy Shield`);

    const ringMatches = matchItemModsToStats(esRing, defenseIndex);
    expect(ringMatches.find(m => m.statId === "explicit.stat_es_flat")).toMatchObject({
      enabled: true,
      isLocalDefense: false,
    });
  });

  it("defaults local weapon damage mods to unchecked on weapons with top DPS", () => {
    const weaponIndex = buildStatIndex([
      {
        id: "explicit",
        entries: [
          { id: "explicit.stat_phys_pct", text: "#% increased Physical Damage" },
          { id: "explicit.stat_add_phys", text: "Adds # to # Physical Damage" },
          { id: "explicit.stat_add_fire", text: "Adds # to # Fire Damage" },
          { id: "explicit.stat_crit", text: "+#% to Critical Damage Bonus" },
        ],
      },
    ]);

    const bow = parseClipboardItemText(`Item Class: Bows
Rarity: Rare
Bramble Horn
Expert Dualstring Bow
--------
Physical Damage: 110-210 (augmented)
Elemental Damage: 20-40 (augmented)
Attacks per Second: 1.50
--------
Item Level: 82
--------
120% increased Physical Damage
Adds 15 to 28 Physical Damage
Adds 20 to 40 Fire Damage
+32% to Critical Damage Bonus`);

    const matches = matchItemModsToStats(bow, weaponIndex);
    expect(matches.find(m => m.statId === "explicit.stat_phys_pct")).toMatchObject({
      enabled: false,
      isLocalWeaponDamage: true,
    });
    expect(matches.find(m => m.statId === "explicit.stat_add_phys")).toMatchObject({
      enabled: false,
      isLocalWeaponDamage: true,
    });
    expect(matches.find(m => m.statId === "explicit.stat_add_fire")).toMatchObject({
      enabled: false,
      isLocalWeaponDamage: true,
    });
    expect(matches.find(m => m.statId === "explicit.stat_crit")).toMatchObject({
      enabled: true,
      isLocalWeaponDamage: false,
    });
  });

  it("attaches includedIn hints to auto-unchecked local defense/DPS/ele-res mods and rollPct to rolled mods", () => {
    const index = buildStatIndex([
      {
        id: "explicit",
        entries: [
          { id: "explicit.stat_es_pct", text: "#% increased Energy Shield" },
          { id: "explicit.stat_fire", text: "+#% to Fire Resistance" },
          { id: "explicit.stat_phys", text: "#% increased Physical Damage" },
        ],
      },
      {
        id: "pseudo",
        entries: [
          { id: "pseudo.pseudo_total_elemental_resistance", text: "+#% total Elemental Resistance" },
        ],
      },
    ]);

    const boots = parseClipboardItemText(`Item Class: Boots
Rarity: Rare
Spirit Stride
Expert Silk Slippers
--------
Energy Shield: 287 (augmented)
--------
Item Level: 81
--------
{ Prefix Modifier "Resplendent" (Tier: 1) }
34(30-40)% increased Energy Shield
{ Suffix Modifier "of the Phoenix" (Tier: 1) }
+40(35-45)% to Fire Resistance`);

    const bootMatches = matchItemModsToStats(boots, index);
    expect(bootMatches.find(m => m.statId === "explicit.stat_es_pct")).toMatchObject({
      enabled: false,
      includedIn: "Included in Energy Shield",
      rollPct: 40,
    });
    expect(bootMatches.find(m => m.statId === "explicit.stat_fire")).toMatchObject({
      enabled: false,
      includedIn: "Included in Total Ele Res",
      rollPct: 50,
    });

    const bow = parseClipboardItemText(`Item Class: Bows
Rarity: Rare
Bramble Horn
Expert Dualstring Bow
--------
Physical Damage: 110-210 (augmented)
Attacks per Second: 1.50
--------
Item Level: 82
--------
120% increased Physical Damage`);
    const bowMatches = matchItemModsToStats(bow, index);
    expect(bowMatches.find(m => m.statId === "explicit.stat_phys")).toMatchObject({
      enabled: false,
      includedIn: "Included in DPS",
    });
  });

  it("supports exactModTypes toggle for fractured/crafted/desecrated mods and forceBaseType for Crafting Base", () => {
    const index = buildStatIndex([
      {
        id: "explicit",
        entries: [{ id: "explicit.stat_life", text: "+# to maximum Life" }],
      },
      {
        id: "fractured",
        entries: [{ id: "fractured.stat_life", text: "+# to maximum Life" }],
      },
    ]);

    const item = parseClipboardItemText(`Item Class: Boots
Rarity: Rare
Spirit Stride
Expert Silk Slippers
--------
Item Level: 82
--------
+80 to maximum Life (fractured)`);

    const matched = matchItemModsToStats(item, index);
    const lifeMod = matched.find(m => m.text === "+80 to maximum Life");
    expect(lifeMod.exactStatId).toBe("fractured.stat_life");
    expect(lifeMod.explicitStatId).toBe("explicit.stat_life");

    const exactQuery = buildTradeSearchQuery(item, matched, {
      game: "poe2",
      customFilters: matched,
      searchOptions: { exactModTypes: true, forceBaseType: true },
    });
    expect(exactQuery.query.type).toBe("Expert Silk Slippers");
    expect(exactQuery.query.stats[0].filters[0].id).toBe("fractured.stat_life");

    const explicitQuery = buildTradeSearchQuery(item, matched, {
      game: "poe2",
      customFilters: matched,
      searchOptions: { exactModTypes: false },
    });
    expect(explicitQuery.query.stats[0].filters[0].id).toBe("explicit.stat_life");
  });

  it("skips mod matching and omits rarity:currency filter for Currency/Stackable items", () => {
    const index = buildStatIndex(MOCK_STATS_RESPONSE);
    const exalted = parseClipboardItemText(`Item Class: Stackable Currency
Rarity: Currency
Exalted Orb
--------
Stack Size: 15/20`);

    expect(matchItemModsToStats(exalted, index)).toEqual([]);

    const query = buildTradeSearchQuery(exalted, [], {
      game: "poe2",
      searchOptions: { rarity: "currency" },
    });
    expect(query.query.type).toBe("Exalted Orb");
    expect(query.query.filters?.type_filters?.filters?.rarity).toBeUndefined();
  });
});
