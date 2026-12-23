import { GAMES } from "./constants.js";
import { extractSummaryFeaturesFromMods } from "./itemTextParser.js";

export const DEFAULT_RATES = {
  [GAMES.POE1]: {
    chaos: 1,
    alch: 0.1,
    vaal: 1,
    exalted: 15,
    divine: 150,
    mirror: 80000,
  },
  [GAMES.POE2]: {
    exalted: 1,
    alch: 0.25,
    regal: 0.2,
    vaal: 1,
    chaos: 3,
    annul: 15,
    divine: 120,
    mirror: 60000,
  },
};

export const normalizePriceToBase = (amount, currency, rates) => {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  const cur = String(currency || "").trim().toLowerCase();
  const rate = rates?.[cur];
  if (!Number.isFinite(rate) || rate <= 0) return null;
  return num * rate;
};

export const formatBasePrice = (baseAmount, game, rates) => {
  if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
    return { amount: 0, currency: game === GAMES.POE2 ? "exalted" : "chaos", display: "—" };
  }

  const divRate = rates?.divine || (game === GAMES.POE2 ? 120 : 150);
  if (baseAmount >= divRate) {
    const divVal = Math.round((baseAmount / divRate) * 10) / 10;
    return { amount: divVal, currency: "divine", display: `${divVal} divine` };
  }

  const baseCur = game === GAMES.POE2 ? "exalted" : "chaos";
  const rounded = baseAmount < 10 ? Math.round(baseAmount * 10) / 10 : Math.round(baseAmount);
  return { amount: rounded, currency: baseCur, display: `${rounded} ${baseCur}` };
};

export const formatPriceInCurrency = (baseAmount, targetCurrency, game, rates) => {
  if (!targetCurrency || targetCurrency === "auto") {
    return formatBasePrice(baseAmount, game, rates);
  }
  if (!Number.isFinite(baseAmount) || baseAmount <= 0) {
    return { amount: 0, currency: targetCurrency, display: "—" };
  }
  const cur = String(targetCurrency).trim().toLowerCase();
  const rate = rates?.[cur] ?? DEFAULT_RATES[game]?.[cur];
  if (!Number.isFinite(rate) || rate <= 0) {
    return formatBasePrice(baseAmount, game, rates);
  }
  const converted = baseAmount / rate;
  const rounded = converted < 10 ? Math.round(converted * 10) / 10 : Math.round(converted);
  return { amount: rounded, currency: cur, display: `${rounded} ${cur}` };
};

export const formatCopyPriceString = (amount, currency) => {
  const num = Number(amount);
  const cur = String(currency || "").trim().toLowerCase();
  if (!Number.isFinite(num) || num <= 0 || !cur) return "";
  const rounded = num < 10 ? Math.round(num * 10) / 10 : Math.round(num);
  return `~b/o ${rounded} ${cur}`;
};

const getItemFeatures = item => {
  const summary =
    typeof item?.totalEleRes === "number" && typeof item?.maxLife === "number"
      ? item
      : extractSummaryFeaturesFromMods(item?.mods || []);

  return {
    totalEleRes: Number(item?.totalEleRes ?? summary.totalEleRes ?? 0),
    chaosRes: Number(item?.chaosRes ?? summary.chaosRes ?? 0),
    maxLife: Number(item?.maxLife ?? summary.maxLife ?? 0),
    spirit: Number(item?.spirit ?? summary.spirit ?? 0),
    rarityFind: Number(item?.rarityFind ?? summary.rarityFind ?? 0),
    moveSpeed: Number(item?.moveSpeed ?? summary.moveSpeed ?? 0),
    plusSkills: Number(item?.plusSkills ?? summary.plusSkills ?? 0),
    totalAttributes: Number(item?.totalAttributes ?? summary.totalAttributes ?? 0),
    ilvl: Number(item?.ilvl ?? 0),
    emptyPrefixes: item?.emptyPrefixes ?? null,
    emptySuffixes: item?.emptySuffixes ?? null,
    corrupted: Boolean(item?.corrupted),
  };
};

/**
 * Compares the user's item against a single comparable market listing,
 * returning human-readable "better" & "worse" diff chips and a relative quality delta.
 */
export const compareItemToListing = (myItem, marketComp) => {
  const mine = getItemFeatures(myItem);
  const comp = getItemFeatures(marketComp);

  const better = [];
  const worse = [];
  let scoreDelta = 0;

  const checkNumeric = (label, myVal, compVal, threshold, weightPerUnit, suffix = "") => {
    const diff = myVal - compVal;
    if (diff >= threshold) {
      better.push(`+${diff}${suffix} ${label}`);
      scoreDelta += diff * weightPerUnit;
    } else if (diff <= -threshold) {
      worse.push(`Market +${Math.abs(diff)}${suffix} ${label}`);
      scoreDelta += diff * weightPerUnit;
    }
  };

  checkNumeric("Ele Res", mine.totalEleRes, comp.totalEleRes, 8, 0.005, "%");
  checkNumeric("Chaos Res", mine.chaosRes, comp.chaosRes, 6, 0.008, "%");
  checkNumeric("Life", mine.maxLife, comp.maxLife, 12, 0.004, "");
  checkNumeric("Spirit", mine.spirit, comp.spirit, 8, 0.009, "");
  checkNumeric("Rarity", mine.rarityFind, comp.rarityFind, 6, 0.007, "%");
  checkNumeric("Move Speed", mine.moveSpeed, comp.moveSpeed, 5, 0.015, "%");
  checkNumeric("Skill Lvls", mine.plusSkills, comp.plusSkills, 1, 0.25, "");
  checkNumeric("Attributes", mine.totalAttributes, comp.totalAttributes, 15, 0.003, "");

  if (mine.ilvl > 0 && comp.ilvl > 0) {
    const ilvlDiff = mine.ilvl - comp.ilvl;
    if (ilvlDiff >= 3) {
      better.push(`+${ilvlDiff} iLvl`);
      scoreDelta += 0.04;
    } else if (ilvlDiff <= -3) {
      worse.push(`Market +${Math.abs(ilvlDiff)} iLvl`);
      scoreDelta -= 0.04;
    }
  }

  if (mine.emptyPrefixes !== null && comp.emptyPrefixes !== null) {
    const pDiff = mine.emptyPrefixes - comp.emptyPrefixes;
    if (pDiff > 0) {
      better.push(`+${pDiff} Empty Prefix`);
      scoreDelta += pDiff * 0.09;
    } else if (pDiff < 0) {
      worse.push(`Market +${Math.abs(pDiff)} Empty Prefix`);
      scoreDelta += pDiff * 0.09;
    }
  }

  if (mine.emptySuffixes !== null && comp.emptySuffixes !== null) {
    const sDiff = mine.emptySuffixes - comp.emptySuffixes;
    if (sDiff > 0) {
      better.push(`+${sDiff} Empty Suffix`);
      scoreDelta += sDiff * 0.07;
    } else if (sDiff < 0) {
      worse.push(`Market +${Math.abs(sDiff)} Empty Suffix`);
      scoreDelta += sDiff * 0.07;
    }
  }

  if (mine.corrupted && !comp.corrupted) {
    worse.push("Yours Corrupted");
    scoreDelta -= 0.12;
  } else if (!mine.corrupted && comp.corrupted) {
    better.push("Uncorrupted");
    scoreDelta += 0.12;
  }

  return {
    better,
    worse,
    scoreDelta: Math.max(-0.45, Math.min(0.45, scoreDelta)),
  };
};

const median = sorted => {
  if (sorted.length === 0) return 0;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[mid - 1] + sorted[mid]) / 2
    : sorted[mid];
};

const buildPriceHistogram = (cleanPrices, cleanMedian, game, rates) => {
  if (!Array.isArray(cleanPrices) || cleanPrices.length === 0) return [];
  const minP = cleanPrices[0];
  const maxP = cleanPrices[cleanPrices.length - 1];

  if (maxP <= minP || cleanPrices.length <= 2) {
    const fmt = formatBasePrice(cleanMedian, game, rates);
    return [
      {
        label: fmt.display,
        count: cleanPrices.length,
        minBase: minP,
        maxBase: maxP,
        pct: 100,
        isMedianBucket: true,
      },
    ];
  }

  const bucketCount = Math.min(5, Math.max(3, Math.ceil(cleanPrices.length / 2)));
  const step = (maxP - minP) / bucketCount;
  const buckets = Array.from({ length: bucketCount }, (_, i) => {
    const bMin = minP + i * step;
    const bMax = i === bucketCount - 1 ? maxP : minP + (i + 1) * step;
    const midFmt = formatBasePrice((bMin + bMax) / 2, game, rates);
    return {
      label: midFmt.display,
      count: 0,
      minBase: bMin,
      maxBase: bMax,
      pct: 0,
      isMedianBucket: cleanMedian >= bMin && cleanMedian <= bMax + (i === bucketCount - 1 ? 0.001 : 0),
    };
  });

  for (const p of cleanPrices) {
    const idx = Math.min(bucketCount - 1, Math.floor((p - minP) / step));
    buckets[idx].count += 1;
  }

  const maxCount = Math.max(1, ...buckets.map(b => b.count));
  return buckets.map(b => ({
    ...b,
    pct: Math.round((b.count / maxCount) * 100),
  }));
};

const computePriceDrivers = (myItem, cleanedComps) => {
  if (!cleanedComps || cleanedComps.length === 0) return [];
  const mine = getItemFeatures(myItem);
  const compFeatures = cleanedComps.map(c => getItemFeatures(c));

  const drivers = [];
  const evalMetric = (label, key, threshold, suffix = "") => {
    const compMed = median(compFeatures.map(f => f[key]).sort((a, b) => a - b));
    const diff = Math.round(mine[key] - compMed);
    if (diff >= threshold) {
      drivers.push({
        label: `+${diff}${suffix} ${label}`,
        impact: "up",
        detail: `Beats market median (${Math.round(compMed)}${suffix})`,
      });
    } else if (diff <= -threshold) {
      drivers.push({
        label: `${diff}${suffix} ${label}`,
        impact: "down",
        detail: `Below market median (${Math.round(compMed)}${suffix})`,
      });
    }
  };

  evalMetric("Skill Lvls", "plusSkills", 1, "");
  evalMetric("Ele Res", "totalEleRes", 10, "%");
  evalMetric("Life", "maxLife", 15, "");
  evalMetric("Spirit", "spirit", 10, "");
  evalMetric("Move Speed", "moveSpeed", 5, "%");
  evalMetric("Chaos Res", "chaosRes", 8, "%");
  evalMetric("Rarity", "rarityFind", 8, "%");
  evalMetric("iLvl", "ilvl", 3, "");

  if (mine.emptyPrefixes !== null && mine.emptyPrefixes > 0) {
    const compWithEmpty = compFeatures.filter(f => (f.emptyPrefixes ?? 0) > 0).length;
    if (compWithEmpty < compFeatures.length / 2) {
      drivers.push({
        label: `${mine.emptyPrefixes} Open Prefix`,
        impact: "up",
        detail: "Craftable slot vs mostly full market items",
      });
    }
  }

  if (mine.corrupted) {
    const uncorruptedRatio =
      compFeatures.filter(f => !f.corrupted).length / compFeatures.length;
    if (uncorruptedRatio >= 0.5) {
      drivers.push({
        label: "Corrupted",
        impact: "down",
        detail: "Cannot be further crafted vs uncorrupted listings",
      });
    }
  }

  return drivers.slice(0, 5);
};

/**
 * Produces an explainable market-backed price estimate (Low / Fair / High)
 * + per-listing Better/Worse diffs after filtering price-fixers and ignored sellers.
 */
export const predictMarketPrice = (
  myItem,
  comparables = [],
  { game = GAMES.POE2, rates = null, ignoredSellers = [] } = {}
) => {
  const activeRates = rates || DEFAULT_RATES[game] || DEFAULT_RATES[GAMES.POE2];
  const ignoredSet = new Set(
    ignoredSellers.map(s => String(s).trim().toLowerCase())
  );

  const pricedComps = [];
  for (const comp of Array.isArray(comparables) ? comparables : []) {
    if (comp?.seller && ignoredSet.has(String(comp.seller).trim().toLowerCase())) {
      continue;
    }
    const basePrice = normalizePriceToBase(
      comp?.priceAmount,
      comp?.priceCurrency,
      activeRates
    );
    if (basePrice === null) continue;
    const diff = compareItemToListing(myItem, comp);
    pricedComps.push({
      ...comp,
      basePrice,
      diff,
    });
  }

  if (pricedComps.length === 0) {
    return {
      validCount: 0,
      outliersRemoved: 0,
      confidence: "Low",
      lowBase: 0,
      fairBase: 0,
      highBase: 0,
      low: formatBasePrice(0, game, activeRates),
      fair: formatBasePrice(0, game, activeRates),
      high: formatBasePrice(0, game, activeRates),
      medianMarket: formatBasePrice(0, game, activeRates),
      reasons: ["No comparable live listings found. Try unchecking a mod or lowering min rolls."],
      histogram: [],
      drivers: [],
      comparables: [],
    };
  }

  const allPricesSorted = pricedComps.map(c => c.basePrice).sort((a, b) => a - b);
  const rawMedian = median(allPricesSorted);

  // Filter extreme bottom price-fixers (<45% of median) when >= 5 comps exist
  let outliersRemoved = 0;
  const cleaned =
    pricedComps.length >= 5
      ? pricedComps.filter(c => {
          const isFixer = c.basePrice < rawMedian * 0.45;
          if (isFixer) outliersRemoved += 1;
          return !isFixer;
        })
      : pricedComps;

  const cleanPrices = cleaned.map(c => c.basePrice).sort((a, b) => a - b);
  const cleanMedian = median(cleanPrices);

  // Median quality delta of user's item vs cleaned comparable pool
  const deltas = cleaned.map(c => c.diff.scoreDelta).sort((a, b) => a - b);
  const medianDelta = median(deltas);

  const fairBase = Math.max(0.5, cleanMedian * (1 + medianDelta));
  const spread = cleanPrices.length >= 4
    ? Math.min(0.3, Math.max(0.12, (cleanPrices[cleanPrices.length - 1] - cleanPrices[0]) / (cleanMedian * 4)))
    : 0.22;

  const lowBase = Math.max(0.5, fairBase * (1 - spread));
  const highBase = fairBase * (1 + spread);

  const confidence =
    cleaned.length >= 8 && spread <= 0.22
      ? "High"
      : cleaned.length >= 4
        ? "Medium"
        : "Low";

  const medianFormatted = formatBasePrice(cleanMedian, game, activeRates);
  const reasons = [
    `Based on ${cleaned.length} live listing(s) (median ${medianFormatted.display})${
      outliersRemoved > 0 ? ` — ${outliersRemoved} price-fixer outlier(s) trimmed` : ""
    }.`,
  ];

  const pct = Math.round(medianDelta * 100);
  if (pct >= 5) {
    reasons.push(`Your item outrolls comparable listings overall (+${pct}% estimated premium).`);
  } else if (pct <= -5) {
    reasons.push(`Comparable listings have stronger stats overall (${pct}% adjustment).`);
  } else {
    reasons.push("Your item rolls closely match the current market median.");
  }

  const histogram = buildPriceHistogram(cleanPrices, cleanMedian, game, activeRates);
  const drivers = computePriceDrivers(myItem, cleaned);

  return {
    validCount: cleaned.length,
    outliersRemoved,
    confidence,
    lowBase,
    fairBase,
    highBase,
    low: formatBasePrice(lowBase, game, activeRates),
    fair: formatBasePrice(fairBase, game, activeRates),
    high: formatBasePrice(highBase, game, activeRates),
    medianMarket: medianFormatted,
    reasons,
    histogram,
    drivers,
    comparables: cleaned.sort((a, b) => a.basePrice - b.basePrice),
  };
};
