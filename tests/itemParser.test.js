import { describe, it, expect } from "vitest";
import { chunkIds, parseListingItem } from "../src/shared/itemParser.js";

describe("itemParser", () => {
  describe("chunkIds", () => {
    it("splits arrays into chunks of at most 10", () => {
      const ids = Array.from({ length: 23 }, (_, i) => `id${i}`);
      const chunks = chunkIds(ids, 10);
      expect(chunks).toHaveLength(3);
      expect(chunks[0]).toHaveLength(10);
      expect(chunks[1]).toHaveLength(10);
      expect(chunks[2]).toHaveLength(3);
    });

    it("returns empty array for empty or invalid input", () => {
      expect(chunkIds([])).toEqual([]);
      expect(chunkIds(null)).toEqual([]);
    });
  });

  describe("parseListingItem", () => {
    it("extracts standard PoE 1 listing details", () => {
      const raw = {
        id: "hash1",
        listing: {
          method: "psapi",
          whisper: "@Seller Hi, I would like to buy your Tabula Rasa",
          whisper_token: "tok_whisper_1",
          price: { amount: 7, currency: "chaos" },
          account: { name: "Acc1", lastCharacterName: "Seller" },
          stash: { name: "DUMP", x: 2, y: 5 },
        },
        item: {
          name: "Tabula Rasa",
          typeLine: "Simple Robe",
          icon: "https://web.poecdn.com/tabula.png",
          league: "Standard",
          frameType: 3,
          ilvl: 80,
          corrupted: true,
          implicitMods: ["+1 to Level of Socketed Gems"],
          explicitMods: ["Has 6 White Sockets"],
        },
      };

      expect(parseListingItem(raw)).toMatchObject({
        itemHash: "hash1",
        itemTitle: "Tabula Rasa Simple Robe",
        icon: "https://web.poecdn.com/tabula.png",
        price: "7 chaos",
        seller: "Seller",
        whisperMessage: "@Seller Hi, I would like to buy your Tabula Rasa",
        whisperToken: "tok_whisper_1",
        hideoutToken: null,
        hideoutTokenExpiresAt: null,
        isAsyncTrade: false,
        league: "Standard",
        frameType: 3,
        ilvl: 80,
        corrupted: true,
        goldFee: null,
        mods: ["+1 to Level of Socketed Gems", "Has 6 White Sockets"],
      });
    });

    it("extracts PoE 2 async trade hideout token, JWT expiry, and gold fee", () => {
      const jwtPayload = Buffer.from(JSON.stringify({ exp: 1800000000 })).toString("base64url");
      const fakeJwt = `eyJ0eXAiOiJKV1QifQ.${jwtPayload}.sig`;

      const raw = {
        id: "hash2",
        listing: {
          method: "merchant",
          fee: 2488,
          hideout_token: fakeJwt,
          price: { amount: 2, currency: "divine" },
          account: { name: "PoE2Seller#1234" },
        },
        item: {
          name: "",
          typeLine: "Ingenuity Utility Belt",
          icon: "https://web.poecdn.com/belt.png",
          league: "Dawn of the Hunt",
          frameType: 3,
          ilvl: 82,
        },
      };

      expect(parseListingItem(raw)).toMatchObject({
        itemHash: "hash2",
        itemTitle: "Ingenuity Utility Belt",
        icon: "https://web.poecdn.com/belt.png",
        price: "2 divine",
        seller: "PoE2Seller#1234",
        whisperMessage: "",
        whisperToken: null,
        hideoutToken: fakeJwt,
        hideoutTokenExpiresAt: 1800000000 * 1000,
        isAsyncTrade: true,
        league: "Dawn of the Hunt",
        goldFee: 2488,
        ilvl: 82,
      });
    });

    it("handles null or malformed payloads safely", () => {
      expect(parseListingItem(null)).toMatchObject({
        itemHash: "",
        itemTitle: "Unknown Item",
        icon: "",
        price: "",
        seller: "",
        whisperMessage: "",
        whisperToken: null,
        hideoutToken: null,
        hideoutTokenExpiresAt: null,
        isAsyncTrade: false,
        league: "",
        frameType: 0,
        ilvl: null,
        corrupted: false,
        goldFee: null,
        mods: [],
      });
    });

    it("extracts implicit/explicit mods, P/S tiers, empty affixes, reqLevel, and totalEleRes", () => {
      const raw = {
        id: "ring1",
        listing: {
          indexed: "2026-12-18T10:00:00Z",
          fee: 10313,
          price: { amount: 5, currency: "chaos" },
          account: { name: "MisterMy#1994" },
        },
        item: {
          name: "Woe Grip",
          typeLine: "Prismatic Ring",
          frameType: 2,
          ilvl: 81,
          requirements: [{ name: "Level", values: [["54", 0]] }],
          implicitMods: ["+8% to all Elemental Resistances"],
          explicitMods: [
            "13% increased Rarity of Items found",
            "+16% to all Elemental Resistances",
            "+32% to Lightning Resistance",
          ],
          extended: {
            mods: {
              explicit: [
                { name: "of Plunder", tier: "P2" },
                { name: "of the Rainbow", tier: "S1" },
                { name: "of the Tempest", tier: "S3" },
              ],
            },
            hashes: {
              explicit: [
                ["stat_a", [0]],
                ["stat_b", [1]],
                ["stat_c", [2]],
              ],
            },
          },
        },
      };

      const parsed = parseListingItem(raw);
      expect(parsed.reqLevel).toBe(54);
      expect(parsed.implicitMods).toEqual(["+8% to all Elemental Resistances"]);
      expect(parsed.explicitModsDetailed).toEqual([
        { text: "13% increased Rarity of Items found", tier: "P2" },
        { text: "+16% to all Elemental Resistances", tier: "S1" },
        { text: "+32% to Lightning Resistance", tier: "S3" },
      ]);
      expect(parsed.emptyPrefixes).toBe(2);
      expect(parsed.emptySuffixes).toBe(1);
      // (8*3) + (16*3) + 32 = 24 + 48 + 32 = 104
      expect(parsed.totalEleRes).toBe(104);
      expect(parsed.indexed).toBe("2026-12-18T10:00:00Z");
    });

    it("parses 2026 PoE 2 object-based mods, bracket markup, tiers, runeMods, and empty affixes", () => {
      const rawPoe2 = {
        id: "poe2_obj_ring",
        listing: {
          indexed: "2026-12-18T11:06:51Z",
          fee: 12618,
          price: { amount: 3, currency: "chaos" },
          account: { name: "StankTank_#0748" },
        },
        item: {
          realm: "poe2",
          name: "Eagle Turn",
          typeLine: "Lazuli Ring",
          frameType: 2,
          ilvl: 82,
          requirements: [{ name: "Level", values: [["65", 0]] }],
          implicitMods: [
            {
              description: "+22% to [Resistances|Fire Resistance]",
              domain: "implicit",
              hash: "stat.implicit.stat_3372524247",
            },
          ],
          runeMods: [
            {
              description: "+12% to [Resistances|Cold Resistance]",
              domain: "rune",
            },
          ],
          explicitMods: [
            {
              description: "Adds 8 to 17 [Physical|Physical] Damage to [Attack|Attacks]",
              domain: "explicit",
              mods: [{ name: "Glinting", tier: "P9" }],
            },
            {
              description: "14% increased [ItemRarity|Rarity of Items] found",
              domain: "explicit",
              mods: [{ name: "of Raiding", tier: "S2" }],
            },
            {
              description: "+45% to [Resistances|Cold Resistance]",
              domain: "explicit",
              mods: [{ name: "of the Narwhal", tier: "S1" }],
            },
          ],
        },
      };

      const parsed = parseListingItem(rawPoe2);
      expect(parsed.implicitMods).toEqual(["+22% to Fire Resistance"]);
      expect(parsed.runeMods).toEqual(["+12% to Cold Resistance"]);
      expect(parsed.explicitModsDetailed).toEqual([
        { text: "Adds 8 to 17 Physical Damage to Attacks", tier: "P9" },
        { text: "14% increased Rarity of Items found", tier: "S2" },
        { text: "+45% to Cold Resistance", tier: "S1" },
      ]);
      expect(parsed.emptyPrefixes).toBe(2);
      expect(parsed.emptySuffixes).toBe(1);
      // 22 + 12 + 45 = 79
      expect(parsed.totalEleRes).toBe(79);
      expect(parsed.mods.length).toBe(5);
      expect(parsed.detailedMods).toEqual([
        { text: "+12% to Cold Resistance", affix: "rune", tier: "RUNE" },
        { text: "+22% to Fire Resistance", affix: "implicit", tier: "IMP" },
        {
          text: "Adds 8 to 17 Physical Damage to Attacks",
          affix: "prefix",
          tier: "P9",
        },
        {
          text: "14% increased Rarity of Items found",
          affix: "suffix",
          tier: "S2",
        },
        {
          text: "+45% to Cold Resistance",
          affix: "suffix",
          tier: "S1",
        },
      ]);
    });
  });
});
