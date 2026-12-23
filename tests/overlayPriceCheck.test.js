// @vitest-environment jsdom
import React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import OverlayPriceCheck from "../src/renderer/components/OverlayPriceCheck.jsx";

const parsePriceCheck = vi.fn();
const runPriceCheck = vi.fn();
let triggerHandler = null;

afterEach(() => {
  cleanup();
});

beforeEach(() => {
  triggerHandler = null;
  parsePriceCheck.mockReset();
  runPriceCheck.mockReset();
  parsePriceCheck.mockResolvedValue({
    game: "poe2",
    parsedItem: { itemTitle: "Test Item" },
    matchedStats: [
      { text: "Strength", value: 20, enabled: true, weight: 50 },
      { text: "Low tier", value: 5, enabled: false, weight: 10 },
      { text: "High tier", value: 80, enabled: false, weight: 70 },
    ],
  });
  runPriceCheck.mockResolvedValue({
    total: 0,
    prediction: {
      fair: { amount: 1, currency: "divine" },
      low: { display: "1c" },
      high: { display: "2c" },
      confidence: "Low",
      histogram: [],
      drivers: [],
      comparables: [],
    },
  });
  window.poeApi = {
    getCurrencies: vi.fn().mockResolvedValue({}),
    getLeagues: vi.fn().mockResolvedValue([]),
    parsePriceCheck,
    runPriceCheck,
    onPriceCheckTriggered: cb => {
      triggerHandler = cb;
      return () => {};
    },
    overlayReady: vi.fn().mockResolvedValue(null),
    hideOverlay: vi.fn(),
    setOverlayCompareCount: vi.fn(),
    copyToClipboard: vi.fn().mockResolvedValue(undefined),
  };
});

test("hidden mods stay in place when toggled", async () => {
  render(React.createElement(OverlayPriceCheck));
  await act(async () => {
    await triggerHandler({ rawText: "copy" });
  });

  // "Low tier" (disabled, weight 10) is hidden; "High tier" (weight 70 >= 65) stays primary despite being disabled.
  expect(screen.getByText(/Show 1 Hidden Mod/)).toBeInTheDocument();
  expect(screen.getByText("High tier")).toBeInTheDocument();

  // Open the hidden section and enable the hidden mod.
  await act(async () => {
    screen.getByText(/Show 1 Hidden Mod/).click();
  });
  const hiddenModBtn = screen.getByText("Low tier").closest("button");
  await act(async () => {
    hiddenModBtn.click();
  });

  // Toggling must not move it out of Hidden Mods.
  expect(screen.getByText(/Show 1 Hidden Mod/)).toBeInTheDocument();
  expect(screen.getByText("Low tier")).toBeInTheDocument();
});

test("displays mod roll ranges next to tier badges", async () => {
  parsePriceCheck.mockResolvedValueOnce({
    game: "poe2",
    parsedItem: { itemTitle: "Golem Eye Ruby Ring" },
    matchedStats: [
      {
        statId: "explicit.stat_fire",
        text: "+42% to Fire Resistance",
        value: 42,
        enabled: true,
        weight: 80,
        tier: "S1",
        rollRange: "(35-45)",
      },
    ],
  });

  render(React.createElement(OverlayPriceCheck));
  await act(async () => {
    await triggerHandler({ rawText: "copy" });
  });

  expect(screen.getByText("S1")).toBeInTheDocument();
  expect(screen.getByText("(35-45)")).toBeInTheDocument();
  expect(screen.getByText("+42% to Fire Resistance")).toBeInTheDocument();
});

test("eye icons toggle multiple non-covering side-by-side comparison cards with P/S badges", async () => {
  runPriceCheck.mockResolvedValue({
    total: 2,
    prediction: {
      fair: { amount: 5, currency: "divine" },
      low: { display: "4 div" },
      high: { display: "6 div" },
      confidence: "High",
      histogram: [],
      drivers: [],
      comparables: [
        {
          itemHash: "abc123",
          itemTitle: "Woe Grip Prismatic Ring",
          frameType: 2,
          priceAmount: 5,
          priceCurrency: "divine",
          ilvl: 82,
          seller: "ExileMerchant",
          indexed: new Date().toISOString(),
          emptyPrefixes: 1,
          emptySuffixes: 0,
          diff: { better: ["+10 Life"], worse: [] },
          detailedMods: [
            { text: "+12% to Cold Resistance", affix: "rune", tier: "RUNE" },
            { text: "+8% to all Elemental Resistances", affix: "implicit", tier: "IMP" },
            { text: "+64 to maximum Life", affix: "prefix", tier: "P1" },
            { text: "+32% to Lightning Resistance", affix: "suffix", tier: "S2" },
          ],
          mods: [
            "+12% to Cold Resistance",
            "+8% to all Elemental Resistances",
            "+64 to maximum Life",
            "+32% to Lightning Resistance",
          ],
        },
        {
          itemHash: "def456",
          itemTitle: "Golem Eye Ruby Ring",
          frameType: 2,
          priceAmount: 6,
          priceCurrency: "divine",
          ilvl: 83,
          seller: "SecondSeller",
          indexed: new Date().toISOString(),
          emptyPrefixes: 0,
          emptySuffixes: 2,
          diff: { better: [], worse: ["Market +15 Life"] },
          detailedMods: [
            { text: "+79 to maximum Life", affix: "prefix", tier: "P1" },
            { text: "+41% to Fire Resistance", affix: "suffix", tier: "S1" },
          ],
          mods: ["+79 to maximum Life", "+41% to Fire Resistance"],
        },
      ],
    },
  });

  render(React.createElement(OverlayPriceCheck));
  await act(async () => {
    await triggerHandler({ rawText: "copy" });
  });

  expect(screen.queryAllByTestId("compare-card")).toHaveLength(0);
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  const eyeBtns = screen.getAllByTitle("Inspect mods side-by-side");
  expect(eyeBtns).toHaveLength(2);

  // Open first listing side-by-side (main panel stays visible and interactive)
  await act(async () => {
    eyeBtns[0].click();
  });
  expect(screen.getAllByTestId("compare-card")).toHaveLength(1);
  expect(screen.getByText("Woe Grip Prismatic Ring")).toBeInTheDocument();
  expect(screen.getByText("P1")).toBeInTheDocument();
  expect(screen.getByText("S2")).toBeInTheDocument();
  expect(screen.getByText("IMP")).toBeInTheDocument();
  expect(screen.getByText("RUNE")).toBeInTheDocument();
  expect(screen.getByText("1 Open P")).toBeInTheDocument();
  expect(window.poeApi.setOverlayCompareCount).toHaveBeenCalledWith(1);

  // Open second listing simultaneously without closing the first
  await act(async () => {
    eyeBtns[1].click();
  });
  expect(screen.getAllByTestId("compare-card")).toHaveLength(2);
  expect(screen.getByText("Golem Eye Ruby Ring")).toBeInTheDocument();
  expect(screen.getByText("2 Open S")).toBeInTheDocument();
  expect(screen.getByText("Comparing 2 listings")).toBeInTheDocument();
  expect(window.poeApi.setOverlayCompareCount).toHaveBeenCalledWith(2);

  // Close only the first card via its close button
  await act(async () => {
    screen.getByLabelText("Close Woe Grip Prismatic Ring preview").click();
  });
  expect(screen.getAllByTestId("compare-card")).toHaveLength(1);
  expect(screen.queryByText("Woe Grip Prismatic Ring")).not.toBeInTheDocument();
  expect(screen.getByText("Golem Eye Ruby Ring")).toBeInTheDocument();

  // Re-open first card and test Clear button
  await act(async () => {
    eyeBtns[0].click();
  });
  expect(screen.getAllByTestId("compare-card")).toHaveLength(2);
  await act(async () => {
    screen.getByText("Clear").click();
  });
  expect(screen.queryAllByTestId("compare-card")).toHaveLength(0);
  expect(window.poeApi.setOverlayCompareCount).toHaveBeenLastCalledWith(0);

  // Re-open one card and verify Escape closes side cards before hiding overlay
  await act(async () => {
    eyeBtns[0].click();
  });
  expect(screen.getAllByTestId("compare-card")).toHaveLength(1);
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
  expect(screen.queryAllByTestId("compare-card")).toHaveLength(0);
  expect(window.poeApi.hideOverlay).not.toHaveBeenCalled();
});

test("renders Expedition hazard warnings, area level, and faction badges", async () => {
  parsePriceCheck.mockResolvedValueOnce({
    game: "poe2",
    parsedItem: {
      itemTitle: "Blighted Canyon Expedition Logbook",
      areaLevel: 81,
      expeditionFactions: ["Knights of the Sun"],
      expeditionWarnings: ["Immune: Fire", "Culling Strike"],
      dangerousMods: ["Damage Reflect"],
    },
    matchedStats: [],
  });

  render(React.createElement(OverlayPriceCheck));
  await act(async () => {
    await triggerHandler({ rawText: "copy" });
  });

  expect(screen.getByText("Area Lv 81")).toBeInTheDocument();
  expect(screen.getByText("Knights of the Sun")).toBeInTheDocument();
  expect(screen.getByText(/Immune: Fire/)).toBeInTheDocument();
  expect(screen.getByText(/Culling Strike/)).toBeInTheDocument();
  expect(screen.getByText(/Damage Reflect/)).toBeInTheDocument();
});

test("auto-enables top Energy Shield over local ES mods and applies -5% tolerance consistently", async () => {
  parsePriceCheck.mockResolvedValueOnce({
    game: "poe2",
    parsedItem: {
      itemTitle: "Spirit Stride Expert Silk Slippers",
      rarity: "Rare",
      energyShield: 287,
      armour: null,
      evasion: null,
      ilvl: 81,
      reqLevel: 72,
      spiritBase: null,
      weaponDps: null,
      explicitMods: [
        "34% increased Energy Shield",
        "+54 to maximum Energy Shield",
        "30% increased Movement Speed",
      ],
    },
    matchedStats: [
      {
        statId: "explicit.stat_ms",
        text: "30% increased Movement Speed",
        value: 30,
        enabled: true,
        weight: 95,
        isLocalDefense: false,
      },
      {
        statId: "explicit.stat_es_pct",
        text: "34% increased Energy Shield",
        value: 34,
        enabled: false,
        weight: 85,
        isLocalDefense: true,
      },
      {
        statId: "explicit.stat_es_flat",
        text: "+54 to maximum Energy Shield",
        value: 54,
        enabled: false,
        weight: 85,
        isLocalDefense: true,
      },
    ],
  });

  render(React.createElement(OverlayPriceCheck));
  await act(async () => {
    await triggerHandler({ rawText: "copy" });
  });

  // Top Energy Shield property auto-enabled with -10% default min (floor(287 * 0.9) = 258)
  const esPropBtn = screen.getByText("Energy Shield").closest("button");
  expect(esPropBtn).toHaveClass("on");
  const initialCall = runPriceCheck.mock.calls[0][0];
  expect(initialCall.searchOptions.equipment.energyShield).toMatchObject({
    enabled: true,
    min: 258,
  });

  // Local ES mods remain visible, unchecked, and manually toggleable
  const localEsBtn = screen.getByText("34% increased Energy Shield").closest("button");
  expect(localEsBtn).not.toHaveClass("on");
  expect(screen.getByText("+54 to maximum Energy Shield")).toBeInTheDocument();

  // Click -5% preset button: updates both mod mins (0.95) and top ES min (floor(287 * 0.95) = 272)
  const minusFiveBtn = screen.getByRole("button", { name: "-5%" });
  await act(async () => {
    minusFiveBtn.click();
  });
  expect(minusFiveBtn).toHaveClass("active");

  const tightCall = runPriceCheck.mock.calls[runPriceCheck.mock.calls.length - 1][0];
  expect(tightCall.searchOptions.equipment.energyShield).toMatchObject({
    enabled: true,
    min: 272,
  });
  expect(tightCall.customFilters.find(f => f.statId === "explicit.stat_ms").min).toBe(28);
  expect(tightCall.customFilters.find(f => f.statId === "explicit.stat_es_pct").min).toBe(32);

  // Clicking Exact updates ES min to 287 and MS min to 30
  await act(async () => {
    screen.getByRole("button", { name: "Exact" }).click();
  });
  const exactCall = runPriceCheck.mock.calls[runPriceCheck.mock.calls.length - 1][0];
  expect(exactCall.searchOptions.equipment.energyShield.min).toBe(287);
  expect(exactCall.customFilters.find(f => f.statId === "explicit.stat_ms").min).toBe(30);
});

test("supports one-click copy price, display currency switcher, roll %, includedIn hint, Base preset, and exact mod toggle", async () => {
  parsePriceCheck.mockResolvedValueOnce({
    game: "poe2",
    parsedItem: {
      itemTitle: "Spirit Stride Expert Silk Slippers",
      baseType: "Expert Silk Slippers",
      rarity: "Rare",
      ilvl: 82,
      energyShield: 287,
      armour: null,
      evasion: null,
      reqLevel: 72,
      spiritBase: null,
      weaponDps: null,
    },
    matchedStats: [
      {
        statId: "implicit.stat_imp",
        text: "+10% to Cold Resistance",
        value: 10,
        enabled: false,
        weight: 60,
        tier: "IMP",
        modType: "implicit",
      },
      {
        statId: "fractured.stat_ms",
        exactStatId: "fractured.stat_ms",
        explicitStatId: "explicit.stat_ms",
        text: "30% increased Movement Speed",
        value: 30,
        enabled: true,
        weight: 95,
        tier: "FRAC",
        modType: "fractured",
        rollRange: "(25-35)",
        rollPct: 50,
      },
      {
        statId: "explicit.stat_es_pct",
        text: "34% increased Energy Shield",
        value: 34,
        enabled: false,
        weight: 85,
        modType: "explicit",
        isLocalDefense: true,
        includedIn: "Included in Energy Shield",
      },
    ],
  });

  runPriceCheck.mockResolvedValue({
    total: 12,
    rates: { exalted: 1, chaos: 3, divine: 120 },
    prediction: {
      fair: { amount: 2, currency: "divine", display: "2 divine", baseAmount: 240 },
      low: { amount: 1.5, currency: "divine", display: "1.5 divine", baseAmount: 180 },
      high: { amount: 2.5, currency: "divine", display: "2.5 divine", baseAmount: 300 },
      confidence: "High",
      histogram: [],
      drivers: [],
      comparables: [],
    },
  });

  render(React.createElement(OverlayPriceCheck));
  await act(async () => {
    await triggerHandler({ rawText: "copy" });
  });

  // Roll % and includedIn hint badge rendered
  expect(screen.getByText("50%")).toBeInTheDocument();
  expect(screen.getByText("Included in Energy Shield")).toBeInTheDocument();

  // One-click copy price copies ~b/o 2 divine and displays Copied!
  const copyBtn = screen.getByTitle("Click to copy ~b/o price");
  await act(async () => {
    copyBtn.click();
  });
  expect(window.poeApi.copyToClipboard).toHaveBeenCalledWith("~b/o 2 divine");
  expect(screen.getByText("Copied!")).toBeInTheDocument();

  // Switch display currency to Exalted -> 240 exalted, copy copies ~b/o 240 exalted
  const currSelect = screen.getByLabelText("Display currency");
  await act(async () => {
    fireEvent.change(currSelect, { target: { value: "exalted" } });
  });
  expect(screen.getByText("240×")).toBeInTheDocument();
  await act(async () => {
    copyBtn.click();
  });
  expect(window.poeApi.copyToClipboard).toHaveBeenCalledWith("~b/o 240 exalted");

  // Exact Mod Types toggle switches to Match as Explicit and passes exactModTypes: false
  const modTypeBtn = screen.getByRole("button", { name: "Exact Mod Types" });
  await act(async () => {
    modTypeBtn.click();
  });
  expect(screen.getByRole("button", { name: "Match as Explicit" })).toBeInTheDocument();
  expect(runPriceCheck.mock.calls[runPriceCheck.mock.calls.length - 1][0].searchOptions.exactModTypes).toBe(false);

  // Crafting Base preset enables ilvl + forceBaseType + implicit/fractured and disables explicit/equipment
  await act(async () => {
    screen.getByRole("button", { name: "Base" }).click();
  });
  const baseCall = runPriceCheck.mock.calls[runPriceCheck.mock.calls.length - 1][0];
  expect(baseCall.searchOptions.forceBaseType).toBe(true);
  expect(baseCall.searchOptions.ilvl.enabled).toBe(true);
  expect(baseCall.searchOptions.equipment.energyShield.enabled).toBe(false);
  expect(baseCall.customFilters.find(f => f.statId === "implicit.stat_imp").enabled).toBe(true);
  expect(baseCall.customFilters.find(f => f.statId === "fractured.stat_ms").enabled).toBe(true);
  expect(baseCall.customFilters.find(f => f.statId === "explicit.stat_es_pct").enabled).toBe(false);
});

test("shows live 429 rate-limit countdown banner instead of raw error dump", async () => {
  vi.useFakeTimers();
  try {
    runPriceCheck.mockRejectedValueOnce(new Error("HTTP 429 Too Many Requests (Retry-After: 5)"));
    render(React.createElement(OverlayPriceCheck));
    await act(async () => {
      await triggerHandler({ rawText: "copy" });
    });

    expect(screen.getByText("Rate limited — retry in 5s")).toBeInTheDocument();
    await act(async () => {
      vi.advanceTimersByTime(2000);
    });
    expect(screen.getByText("Rate limited — retry in 3s")).toBeInTheDocument();
  } finally {
    vi.useRealTimers();
  }
});