// @vitest-environment jsdom
import React from "react";
import { act, cleanup, render, screen } from "@testing-library/react";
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

test("eye icon opens floating listing preview modal and dismisses via close, backdrop, or Escape", async () => {
  runPriceCheck.mockResolvedValue({
    total: 1,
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
          diff: { better: ["+10 Life"], worse: [] },
          mods: [
            "+64 to maximum Life",
            "+32% to Lightning Resistance",
            "+16% to all Elemental Resistances",
          ],
        },
      ],
    },
  });

  render(React.createElement(OverlayPriceCheck));
  await act(async () => {
    await triggerHandler({ rawText: "copy" });
  });

  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  const eyeBtn = screen.getByTitle("Inspect mods & comparison");
  await act(async () => {
    eyeBtn.click();
  });

  const dialog = screen.getByRole("dialog");
  expect(dialog).toBeInTheDocument();
  expect(screen.getByText("Woe Grip Prismatic Ring")).toBeInTheDocument();
  expect(screen.getByText("+64 to maximum Life")).toBeInTheDocument();
  expect(screen.getByText("+16% to all Elemental Resistances")).toBeInTheDocument();

  // Escape closes preview modal first without hiding the overlay
  await act(async () => {
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
  });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  expect(window.poeApi.hideOverlay).not.toHaveBeenCalled();

  // Re-open and dismiss via backdrop click
  await act(async () => {
    eyeBtn.click();
  });
  expect(screen.getByRole("dialog")).toBeInTheDocument();
  await act(async () => {
    screen.getByRole("dialog").click();
  });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

  // Re-open and dismiss via close button
  await act(async () => {
    eyeBtn.click();
  });
  await act(async () => {
    screen.getByLabelText("Close preview").click();
  });
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});