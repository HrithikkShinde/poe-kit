import { MAX_FETCH_BATCH_SIZE } from "./constants.js";

export const chunkIds = (ids, chunkSize = MAX_FETCH_BATCH_SIZE) => {
  if (!Array.isArray(ids) || ids.length === 0) {
    return [];
  }

  const size = Math.max(1, Number(chunkSize) || MAX_FETCH_BATCH_SIZE);
  const chunks = [];
  for (let i = 0; i < ids.length; i += size) {
    chunks.push(ids.slice(i, i + size));
  }
  return chunks;
};

const decodeJwtExpMs = token => {
  if (typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length < 2) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const jsonStr =
      typeof Buffer !== "undefined"
        ? Buffer.from(padded, "base64").toString("utf8")
        : atob(padded);
    const parsed = JSON.parse(jsonStr);
    return Number.isFinite(parsed?.exp) ? parsed.exp * 1000 : null;
  } catch {
    return null;
  }
};

const INLINE_ROLL_RANGE_RE =
  /(\d+(?:\.\d+)?)\s*\(\s*([+-]?\d+(?:\.\d+)?)\s*(?:-|–|to)\s*([+-]?\d+(?:\.\d+)?)\s*\)/gi;

export const extractModRollRange = raw => {
  if (typeof raw !== "string" || !raw) return null;
  const ranges = [];
  for (const match of raw.matchAll(INLINE_ROLL_RANGE_RE)) {
    ranges.push(`${match[2]}-${match[3]}`);
  }
  if (ranges.length === 0) return null;
  return `(${ranges.join(" / ")})`;
};

export const cleanPoe2ModText = raw => {
  if (typeof raw !== "string") return "";
  return raw
    // [Keyword|Display Text] -> Display Text, [Keyword] -> Keyword
    .replace(/\[([^\]|]+)\|([^\]]+)\]/g, "$2")
    .replace(/\[([^\]]+)\]/g, "$1")
    // Inline Ctrl+Alt+C roll ranges: +22(20-30)% -> +22%, 8(6-9) -> 8
    .replace(INLINE_ROLL_RANGE_RE, "$1")
    .replace(/\s+/g, " ")
    .trim();
};

const extractModText = entry => {
  if (typeof entry === "string") return cleanPoe2ModText(entry);
  if (entry && typeof entry === "object") {
    const rawText =
      typeof entry.description === "string"
        ? entry.description
        : typeof entry.text === "string"
          ? entry.text
          : "";
    return cleanPoe2ModText(rawText);
  }
  return "";
};

const extractObjectModTiers = entry => {
  if (!entry || typeof entry !== "object" || !Array.isArray(entry.mods)) {
    return [];
  }
  return entry.mods
    .map(m => (typeof m?.tier === "string" ? m.tier.trim() : ""))
    .filter(Boolean);
};

const cleanModList = list =>
  Array.isArray(list)
    ? list.map(extractModText).filter(Boolean)
    : [];

const buildDetailedExplicitMods = item => {
  const rawList = Array.isArray(item?.explicitMods) ? item.explicitMods : [];
  const extMods = Array.isArray(item?.extended?.mods?.explicit)
    ? item.extended.mods.explicit
    : [];
  const extHashes = Array.isArray(item?.extended?.hashes?.explicit)
    ? item.extended.hashes.explicit
    : [];

  return rawList
    .map((entry, idx) => {
      const text = extractModText(entry);
      if (!text) return null;

      // PoE 2 (2026) carries tier directly on explicitMods[idx].mods[].tier
      const inlineTiers = extractObjectModTiers(entry);
      if (inlineTiers.length > 0) {
        return { text, tier: inlineTiers.join("+") };
      }

      // PoE 1 carries tier on extended.mods.explicit via extended.hashes.explicit
      const hashEntry = extHashes[idx];
      const modIndices = Array.isArray(hashEntry?.[1]) ? hashEntry[1] : [idx];
      const tiers = modIndices
        .map(mi => extMods[mi]?.tier)
        .filter(t => typeof t === "string" && t.trim());
      const tier = tiers.length > 0 ? tiers.join("+") : null;
      return { text, tier };
    })
    .filter(Boolean);
};

const inferAffixFromTier = tier => {
  const t = String(tier || "").trim().toUpperCase();
  if (t.startsWith("P")) return "prefix";
  if (t.startsWith("S")) return "suffix";
  return null;
};

const buildAllDetailedMods = ({
  enchantMods,
  runeMods,
  fracturedMods,
  implicitMods,
  desecratedMods,
  explicitModsDetailed,
  craftedMods,
}) => [
  ...enchantMods.map(text => ({ text, affix: "enchant", tier: "ENC" })),
  ...runeMods.map(text => ({ text, affix: "rune", tier: "RUNE" })),
  ...implicitMods.map(text => ({ text, affix: "implicit", tier: "IMP" })),
  ...fracturedMods.map(text => ({ text, affix: "fractured", tier: "FRAC" })),
  ...desecratedMods.map(text => ({ text, affix: "desecrated", tier: "DESC" })),
  ...explicitModsDetailed.map(m => ({
    text: m.text,
    affix: inferAffixFromTier(m.tier) || "explicit",
    tier: m.tier || null,
  })),
  ...craftedMods.map(text => ({ text, affix: "crafted", tier: "CRAFT" })),
];

const computeEmptyAffixes = (frameType, extendedMods) => {
  // Only Rare items (frameType 2) have standard 3 Prefix / 3 Suffix slots
  if (frameType !== 2 || !Array.isArray(extendedMods) || extendedMods.length === 0) {
    return { emptyPrefixes: null, emptySuffixes: null };
  }

  let prefixes = 0;
  let suffixes = 0;
  for (const mod of extendedMods) {
    const tier = String(mod?.tier || "").trim().toUpperCase();
    if (tier.startsWith("P")) prefixes += 1;
    else if (tier.startsWith("S")) suffixes += 1;
  }

  if (prefixes === 0 && suffixes === 0) {
    return { emptyPrefixes: null, emptySuffixes: null };
  }

  return {
    emptyPrefixes: Math.max(0, 3 - prefixes),
    emptySuffixes: Math.max(0, 3 - suffixes),
  };
};

const extractReqLevel = requirements => {
  if (!Array.isArray(requirements)) return null;
  const lvl = requirements.find(
    r => typeof r?.name === "string" && r.name.toLowerCase().includes("level")
  );
  const raw = lvl?.values?.[0]?.[0];
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
};

const computeTotalEleRes = allMods => {
  let total = 0;
  for (const mod of allMods) {
    const allMatch = mod.match(/([+-]?\d+)%?\s+to\s+all\s+Elemental\s+Resistances/i);
    if (allMatch) {
      total += Number(allMatch[1]) * 3;
      continue;
    }
    const dualMatch = mod.match(
      /([+-]?\d+)%?\s+to\s+(?:Fire|Cold|Lightning)\s+and\s+(?:Fire|Cold|Lightning)\s+Resistances/i
    );
    if (dualMatch) {
      total += Number(dualMatch[1]) * 2;
      continue;
    }
    const singleMatch = mod.match(
      /([+-]?\d+)%?\s+to\s+(?:Fire|Cold|Lightning)\s+Resistance\b/i
    );
    if (singleMatch) {
      total += Number(singleMatch[1]);
    }
  }
  return total > 0 ? total : null;
};

const extractCombatStats = extended => {
  if (!extended || typeof extended !== "object") return [];
  const stats = [];
  if (Number.isFinite(extended.dps) && extended.dps > 0) {
    stats.push({ label: "DPS", value: Math.round(extended.dps) });
  }
  if (Number.isFinite(extended.pdps) && extended.pdps > 0 && extended.pdps !== extended.dps) {
    stats.push({ label: "pDPS", value: Math.round(extended.pdps) });
  }
  if (Number.isFinite(extended.ar) && extended.ar > 0) {
    stats.push({ label: "Armour", value: Math.round(extended.ar) });
  }
  if (Number.isFinite(extended.ev) && extended.ev > 0) {
    stats.push({ label: "Evasion", value: Math.round(extended.ev) });
  }
  if (Number.isFinite(extended.es) && extended.es > 0) {
    stats.push({ label: "ES", value: Math.round(extended.es) });
  }
  return stats;
};

export const parseListingItem = raw => {
  if (!raw || typeof raw !== "object") {
    return {
      itemHash: "",
      itemTitle: "Unknown Item",
      icon: "",
      price: "",
      priceAmount: null,
      priceCurrency: "",
      seller: "",
      whisperMessage: "",
      whisperToken: null,
      hideoutToken: null,
      hideoutTokenExpiresAt: null,
      isAsyncTrade: false,
      league: "",
      frameType: 0,
      ilvl: null,
      reqLevel: null,
      corrupted: false,
      goldFee: null,
      mods: [],
      enchantMods: [],
      implicitMods: [],
      runeMods: [],
      fracturedMods: [],
      desecratedMods: [],
      explicitModsDetailed: [],
      detailedMods: [],
      craftedMods: [],
      emptyPrefixes: null,
      emptySuffixes: null,
      totalEleRes: null,
      combatStats: [],
      indexed: null,
    };
  }

  const listing = raw.listing || {};
  const item = raw.item || {};
  const account = listing.account || {};
  const priceObj = listing.price || {};

  const titleParts = [item.name, item.typeLine]
    .map(part => (typeof part === "string" ? part.trim() : ""))
    .filter(Boolean);

  const itemTitle = titleParts.length > 0 ? titleParts.join(" ") : "Unknown Item";

  const hasPrice =
    priceObj.amount !== undefined &&
    priceObj.amount !== null &&
    Boolean(priceObj.currency);

  const price = hasPrice ? `${priceObj.amount} ${priceObj.currency}` : "";
  const priceAmount = hasPrice ? priceObj.amount : null;
  const priceCurrency = hasPrice ? String(priceObj.currency) : "";

  const seller = account.lastCharacterName || account.name || "";
  const whisperMessage = typeof listing.whisper === "string" ? listing.whisper : "";
  const whisperToken =
    typeof listing.whisper_token === "string" && listing.whisper_token
      ? listing.whisper_token
      : null;
  const hideoutToken =
    typeof listing.hideout_token === "string" && listing.hideout_token
      ? listing.hideout_token
      : null;

  const isAsyncTrade = Boolean(hideoutToken) || listing.method === "merchant";

  const enchantMods = cleanModList(item.enchantMods);
  const implicitMods = cleanModList(item.implicitMods);
  const runeMods = cleanModList(item.runeMods);
  const fracturedMods = cleanModList(item.fracturedMods);
  const desecratedMods = cleanModList(item.desecratedMods);
  const explicitModsDetailed = buildDetailedExplicitMods(item);
  const craftedMods = cleanModList(item.craftedMods);
  const detailedMods = buildAllDetailedMods({
    enchantMods,
    runeMods,
    fracturedMods,
    implicitMods,
    desecratedMods,
    explicitModsDetailed,
    craftedMods,
  });
  const allMods = [
    ...enchantMods,
    ...runeMods,
    ...fracturedMods,
    ...implicitMods,
    ...desecratedMods,
    ...explicitModsDetailed.map(m => m.text),
    ...craftedMods,
  ];

  const frameType = Number.isFinite(item.frameType) ? item.frameType : 0;
  const extExplicit = [
    ...(Array.isArray(item?.extended?.mods?.explicit)
      ? item.extended.mods.explicit
      : []),
    ...(Array.isArray(item?.extended?.mods?.fractured)
      ? item.extended.mods.fractured
      : []),
    ...(Array.isArray(item?.extended?.mods?.crafted)
      ? item.extended.mods.crafted
      : []),
  ];

  // PoE 2 (2026) stores Prefix/Suffix tiers inside object mod entries instead of extended.mods
  const inlineModObjects = [
    ...(Array.isArray(item.explicitMods) ? item.explicitMods : []),
    ...(Array.isArray(item.fracturedMods) ? item.fracturedMods : []),
    ...(Array.isArray(item.desecratedMods) ? item.desecratedMods : []),
    ...(Array.isArray(item.craftedMods) ? item.craftedMods : []),
  ].flatMap(entry =>
    entry && typeof entry === "object" && Array.isArray(entry.mods)
      ? entry.mods
      : []
  );

  const affixSource = extExplicit.length > 0 ? extExplicit : inlineModObjects;
  const { emptyPrefixes, emptySuffixes } = computeEmptyAffixes(
    frameType,
    affixSource
  );

  return {
    itemHash: typeof raw.id === "string" ? raw.id : "",
    itemTitle,
    icon: typeof item.icon === "string" ? item.icon : "",
    price,
    priceAmount,
    priceCurrency,
    seller,
    whisperMessage,
    whisperToken,
    hideoutToken,
    hideoutTokenExpiresAt: decodeJwtExpMs(hideoutToken),
    isAsyncTrade,
    league: typeof item.league === "string" ? item.league : "",
    frameType,
    ilvl: Number.isFinite(item.ilvl) ? item.ilvl : null,
    reqLevel: extractReqLevel(item.requirements),
    corrupted: Boolean(item.corrupted),
    goldFee: Number.isFinite(listing.fee) ? listing.fee : null,
    mods: allMods,
    enchantMods,
    implicitMods,
    runeMods,
    fracturedMods,
    desecratedMods,
    explicitModsDetailed,
    detailedMods,
    craftedMods,
    emptyPrefixes,
    emptySuffixes,
    totalEleRes: computeTotalEleRes(allMods),
    combatStats: extractCombatStats(item.extended),
    indexed: typeof listing.indexed === "string" ? listing.indexed : null,
  };
};
