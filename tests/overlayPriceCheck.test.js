// @vitest-environment jsdom
import React from "react";
import { act, render, screen } from "@testing-library/react";
import { beforeEach, expect, test, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import OverlayPriceCheck from "../src/renderer/components/OverlayPriceCheck.jsx";

const parsePriceCheck = vi.fn();
const runPriceCheck = vi.fn();
let triggerHandler = null;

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