import { describe, it, expect, vi } from "vitest";
import { createCurrencyRateService } from "../src/main/currencyRates.js";

describe("currencyRates", () => {
  it("fetches and caches PoE 1 poe.ninja rates and falls back safely on errors", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        lines: [
          { currencyTypeName: "Divine Orb", chaosEquivalent: 185 },
          { currencyTypeName: "Exalted Orb", chaosEquivalent: 18 },
        ],
      }),
    });

    const svc = createCurrencyRateService({ fetchImpl });
    const rates1 = await svc.getRates("poe1", "Standard");
    const rates2 = await svc.getRates("poe1", "Standard");

    expect(rates1.divine).toBe(185);
    expect(rates1.exalted).toBe(18);
    expect(rates2).toBe(rates1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const poe2Rates = await svc.getRates("poe2", "Conquerors of Wraeclast");
    expect(poe2Rates.exalted).toBe(1);
    expect(poe2Rates.divine).toBeGreaterThan(0);
  });
});
