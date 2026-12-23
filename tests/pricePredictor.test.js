import { describe, it, expect } from "vitest";
import {
  normalizePriceToBase,
  formatBasePrice,
  formatPriceInCurrency,
  formatCopyPriceString,
  compareItemToListing,
  predictMarketPrice,
} from "../src/shared/pricePredictor.js";

describe("pricePredictor", () => {
  const poe2Rates = { exalted: 1, chaos: 3, divine: 120, mirror: 60000 };

  it("normalizes mixed PoE 2 currencies into exalted baseline and formats cleanly", () => {
    expect(normalizePriceToBase(10, "exalted", poe2Rates)).toBe(10);
    expect(normalizePriceToBase(5, "chaos", poe2Rates)).toBe(15);
    expect(normalizePriceToBase(1, "divine", poe2Rates)).toBe(120);

    expect(formatBasePrice(15, "poe2", poe2Rates)).toEqual({
      amount: 15,
      currency: "exalted",
      display: "15 exalted",
    });
    expect(formatBasePrice(240, "poe2", poe2Rates)).toEqual({
      amount: 2,
      currency: "divine",
      display: "2 divine",
    });
  });

  it("computes Better / Worse diff chips between user item and comparable listing", () => {
    const myItem = {
      rarity: "Rare",
      ilvl: 82,
      totalEleRes: 104,
      maxLife: 70,
      rarityFind: 15,
      emptyPrefixes: 2,
      emptySuffixes: 1,
      corrupted: false,
    };

    const marketComp = {
      itemHash: "c1",
      itemTitle: "Storm Coil Prismatic Ring",
      priceAmount: 10,
      priceCurrency: "exalted",
      ilvl: 78,
      totalEleRes: 80,
      maxLife: 95,
      rarityFind: 0,
      emptyPrefixes: 1,
      emptySuffixes: 1,
      corrupted: false,
    };

    const diff = compareItemToListing(myItem, marketComp);
    expect(diff.better.some(d => d.includes("Ele Res"))).toBe(true);
    expect(diff.better.some(d => d.includes("Empty Prefix"))).toBe(true);
    expect(diff.worse.some(d => d.includes("Life"))).toBe(true);
    expect(diff.scoreDelta).toBeGreaterThan(0);
  });

  it("filters price-fixers and estimates higher price when user item beats median comps", () => {
    const myItem = {
      rarity: "Rare",
      ilvl: 82,
      totalEleRes: 110,
      maxLife: 85,
      emptyPrefixes: 2,
      emptySuffixes: 1,
      corrupted: false,
    };

    // 1 price-fixer at 1 ex, 6 normal listings at 10-14 ex with lower res/life
    const comps = [
      { itemHash: "pf", seller: "Fixer#1", priceAmount: 1, priceCurrency: "exalted", totalEleRes: 80, maxLife: 60, ilvl: 78, emptyPrefixes: 0 },
      { itemHash: "a", seller: "S1", priceAmount: 10, priceCurrency: "exalted", totalEleRes: 80, maxLife: 60, ilvl: 78, emptyPrefixes: 0 },
      { itemHash: "b", seller: "S2", priceAmount: 11, priceCurrency: "exalted", totalEleRes: 82, maxLife: 65, ilvl: 79, emptyPrefixes: 1 },
      { itemHash: "c", seller: "S3", priceAmount: 12, priceCurrency: "exalted", totalEleRes: 85, maxLife: 62, ilvl: 80, emptyPrefixes: 0 },
      { itemHash: "d", seller: "S4", priceAmount: 12, priceCurrency: "exalted", totalEleRes: 80, maxLife: 68, ilvl: 79, emptyPrefixes: 1 },
      { itemHash: "e", seller: "S5", priceAmount: 14, priceCurrency: "exalted", totalEleRes: 88, maxLife: 70, ilvl: 80, emptyPrefixes: 0 },
      { itemHash: "f", seller: "S6", priceAmount: 15, priceCurrency: "exalted", totalEleRes: 90, maxLife: 72, ilvl: 81, emptyPrefixes: 1 },
    ];

    const prediction = predictMarketPrice(myItem, comps, {
      game: "poe2",
      rates: poe2Rates,
      ignoredSellers: [],
    });

    expect(prediction.outliersRemoved).toBe(1);
    expect(prediction.validCount).toBe(6);
    expect(prediction.fairBase).toBeGreaterThan(12);
    expect(prediction.lowBase).toBeLessThanOrEqual(prediction.fairBase);
    expect(prediction.highBase).toBeGreaterThanOrEqual(prediction.fairBase);
    expect(["Medium", "High"]).toContain(prediction.confidence);
    expect(prediction.reasons.length).toBeGreaterThan(0);
    expect(Array.isArray(prediction.histogram)).toBe(true);
    expect(prediction.histogram.length).toBeGreaterThan(0);
    expect(prediction.histogram.some(b => b.isMedianBucket)).toBe(true);
    expect(Array.isArray(prediction.drivers)).toBe(true);
    expect(prediction.drivers.some(d => d.impact === "up" && /Ele Res/i.test(d.label))).toBe(true);
  });

  it("converts estimates into target display currencies and formats ~b/o copy strings", () => {
    expect(formatPriceInCurrency(240, "exalted", "poe2", poe2Rates)).toEqual({
      amount: 240,
      currency: "exalted",
      display: "240 exalted",
    });
    expect(formatPriceInCurrency(240, "chaos", "poe2", poe2Rates)).toEqual({
      amount: 80,
      currency: "chaos",
      display: "80 chaos",
    });
    expect(formatPriceInCurrency(240, "divine", "poe2", poe2Rates)).toEqual({
      amount: 2,
      currency: "divine",
      display: "2 divine",
    });
    expect(formatPriceInCurrency(240, "auto", "poe2", poe2Rates)).toEqual({
      amount: 2,
      currency: "divine",
      display: "2 divine",
    });

    expect(formatCopyPriceString(14.7, "exalted")).toBe("~b/o 15 exalted");
    expect(formatCopyPriceString(2.34, "divine")).toBe("~b/o 2.3 divine");
    expect(formatCopyPriceString(2.0, "divine")).toBe("~b/o 2 divine");
  });
});
