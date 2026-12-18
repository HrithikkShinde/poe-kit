import { GAMES } from "../shared/constants.js";
import { DEFAULT_RATES } from "../shared/pricePredictor.js";

const CACHE_TTL_MS = 30 * 60 * 1000;

export const createCurrencyRateService = ({ fetchImpl = globalThis.fetch } = {}) => {
  const cache = {};

  const getRates = async (game, league) => {
    const targetGame = game === GAMES.POE1 ? GAMES.POE1 : GAMES.POE2;
    const cacheKey = `${targetGame}:${league || "default"}`;
    const cached = cache[cacheKey];
    if (cached && Date.now() - cached.fetchedAt < CACHE_TTL_MS) {
      return cached.rates;
    }

    const baseRates = { ...DEFAULT_RATES[targetGame] };

    try {
      if (targetGame === GAMES.POE1 && league) {
        const url = `https://poe.ninja/api/data/currencyoverview?league=${encodeURIComponent(
          league
        )}&type=Currency`;
        const res = await fetchImpl(url, {
          headers: { "User-Agent": "ExileLive/3.0.0" },
        });
        if (res.ok) {
          const data = await res.json();
          const nameMap = {
            "Divine Orb": "divine",
            "Exalted Orb": "exalted",
            "Vaal Orb": "vaal",
            "Orb of Alchemy": "alch",
            "Mirror of Kalandra": "mirror",
          };
          for (const line of Array.isArray(data?.lines) ? data.lines : []) {
            const id = nameMap[line?.currencyTypeName];
            if (id && Number.isFinite(line?.chaosEquivalent) && line.chaosEquivalent > 0) {
              baseRates[id] = line.chaosEquivalent;
            }
          }
        }
      }
    } catch {
      // Fall back cleanly to calibrated defaults if offline or rate-limited
    }

    cache[cacheKey] = { rates: baseRates, fetchedAt: Date.now() };
    return baseRates;
  };

  return { getRates };
};
