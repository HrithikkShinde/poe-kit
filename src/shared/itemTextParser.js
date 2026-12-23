import { GAMES } from "./constants.js";
import { cleanPoe2ModText, extractModRollRange } from "./itemParser.js";

const POE2_ITEM_CLASSES = new Set([
  "tablet",
  "tablets",
  "waystone",
  "waystones",
  "crossbow",
  "crossbows",
  "quarterstaff",
  "quarterstaves",
  "foci",
  "focus",
  "charm",
  "charms",
  "soul core",
  "soul cores",
  "rune",
  "runes",
  "spear",
  "spears",
  "flail",
  "flails",
  "buckler",
  "bucklers",
  "socketable",
  "socketables",
  "omen",
  "omens",
]);

export const detectGameFromItemText = rawText => {
  if (typeof rawText !== "string" || !rawText.trim()) return null;

  const classMatch = rawText.match(/^Item Class:\s*(.+)$/m);
  if (classMatch) {
    const cls = classMatch[1].trim().toLowerCase();
    if (POE2_ITEM_CLASSES.has(cls)) return GAMES.POE2;
  }

  if (
    /^Spirit:\s*\d+/m.test(rawText) ||
    /^Charm Slots:\s*\d+/m.test(rawText) ||
    /\b(Ritual|Breach|Delirium|Expedition|Precursor|Overseer|Irradiated)\s+(?:Precursor\s+)?Tablet\b/i.test(
      rawText
    ) ||
    /\bWaystone\s*\(Tier/i.test(rawText)
  ) {
    return GAMES.POE2;
  }

  if (
    /^Sockets:\s*[RGBW]+(?:-[RGBW]+)+/m.test(rawText) ||
    /(Shaper|Elder|Crusader|Redeemer|Hunter|Warlord) Item/i.test(rawText)
  ) {
    return GAMES.POE1;
  }

  return null;
};

export const extractSummaryFeaturesFromMods = allMods => {
  let totalEleRes = 0;
  let chaosRes = 0;
  let maxLife = 0;
  let maxEsFlat = 0;
  let spirit = 0;
  let rarityFind = 0;
  let moveSpeed = 0;
  let plusSkills = 0;
  let totalAttributes = 0;

  for (const rawMod of Array.isArray(allMods) ? allMods : []) {
    const mod = String(rawMod || "").trim();
    if (!mod) continue;

    const allRes = mod.match(/([+-]?\d+)%?\s+to\s+all\s+Elemental\s+Resistances/i);
    if (allRes) {
      totalEleRes += Number(allRes[1]) * 3;
      continue;
    }

    const dualRes = mod.match(
      /([+-]?\d+)%?\s+to\s+(?:Fire|Cold|Lightning)\s+and\s+(?:Fire|Cold|Lightning)\s+Resistances/i
    );
    if (dualRes) {
      totalEleRes += Number(dualRes[1]) * 2;
      continue;
    }

    const singleRes = mod.match(
      /([+-]?\d+)%?\s+to\s+(?:Fire|Cold|Lightning)\s+Resistance\b/i
    );
    if (singleRes) {
      totalEleRes += Number(singleRes[1]);
      continue;
    }

    const chaosMatch = mod.match(/([+-]?\d+)%?\s+to\s+Chaos\s+Resistance/i);
    if (chaosMatch) chaosRes += Number(chaosMatch[1]);

    const lifeMatch = mod.match(/\+(\d+)\s+to\s+maximum\s+Life/i);
    if (lifeMatch) maxLife += Number(lifeMatch[1]);

    const esMatch = mod.match(/\+(\d+)\s+to\s+maximum\s+Energy\s+Shield/i);
    if (esMatch) maxEsFlat += Number(esMatch[1]);

    const spiritMatch = mod.match(/\+(\d+)\s+to\s+Spirit/i);
    if (spiritMatch) spirit += Number(spiritMatch[1]);

    const rarMatch = mod.match(/(\d+)%\s+increased\s+Rarity\s+of\s+Items\s+found/i);
    if (rarMatch) rarityFind += Number(rarMatch[1]);

    const msMatch = mod.match(/(\d+)%\s+increased\s+Movement\s+Speed/i);
    if (msMatch) moveSpeed += Number(msMatch[1]);

    const skillMatch = mod.match(/\+(\d+)\s+to\s+Level\s+of\s+all\s+.+Skills?/i);
    if (skillMatch) plusSkills += Number(skillMatch[1]);

    const allAttr = mod.match(/\+(\d+)\s+to\s+all\s+Attributes/i);
    if (allAttr) {
      totalAttributes += Number(allAttr[1]) * 3;
    } else {
      const attrMatch = mod.match(
        /\+(\d+)\s+to\s+(?:Strength|Dexterity|Intelligence)\b/i
      );
      if (attrMatch) totalAttributes += Number(attrMatch[1]);
    }
  }

  return {
    totalEleRes,
    chaosRes,
    maxLife,
    maxEsFlat,
    spirit,
    rarityFind,
    moveSpeed,
    plusSkills,
    totalAttributes,
  };
};

const DANGEROUS_MAP_MOD_PATTERNS = [
  { regex: /reflects?\s+\d+%\s+of\s+(physical|elemental)\s+damage/i, label: "Damage Reflect" },
  { regex: /cannot\s+regenerate\s+life|less\s+recovery\s+rate/i, label: "No/Less Regen" },
  { regex: /cannot\s+leech/i, label: "Cannot Leech" },
  { regex: /-\d+%\s+maximum\s+player\s+resistances/i, label: "-Max Resistances" },
  { regex: /penetrate\s+\d+%\s+elemental\s+resistances/i, label: "Ele Penetration" },
  { regex: /extra\s+.*damage\s+as\s+(chaos|fire|cold|lightning)/i, label: "Extra Ele/Chaos Dmg" },
  { regex: /monsters\s+have\s+\d+%\s+increased\s+critical\s+(hit|strike)\s+chance/i, label: "Monster Crit" },
  { regex: /players\s+are\s+cursed\s+with\s+(temporal\s+chains|vulnerability|elemental\s+weakness|enfeeble)/i, label: "Curse on Players" },
  { regex: /patches\s+of\s+(burning|chilled|shocked|desecrated)\s+ground/i, label: "Hazardous Ground" },
];

const parseDamageRangeAvg = text => {
  const matches = [...String(text || "").matchAll(/(\d+)\s*-\s*(\d+)/g)];
  if (matches.length === 0) return 0;
  return matches.reduce((sum, m) => sum + (Number(m[1]) + Number(m[2])) / 2, 0);
};

const EXPEDITION_HAZARD_PATTERNS = [
  { regex: /immune\s+to\s+physical\s+damage/i, label: "Immune: Physical" },
  { regex: /immune\s+to\s+fire\s+damage/i, label: "Immune: Fire" },
  { regex: /immune\s+to\s+cold\s+damage/i, label: "Immune: Cold" },
  { regex: /immune\s+to\s+lightning\s+damage/i, label: "Immune: Lightning" },
  { regex: /immune\s+to\s+chaos\s+damage/i, label: "Immune: Chaos" },
  { regex: /immune\s+to\s+elemental\s+damage/i, label: "Immune: Elemental" },
  { regex: /immune\s+to\s+curses/i, label: "Immune: Curses" },
  {
    regex: /culling\s+strike|kill\s+enemies\s+that\s+have\s+\d+%\s+or\s+lower\s+life/i,
    label: "Culling Strike",
  },
  {
    regex: /overwhelm\s+\d+%\s+(?:of\s+)?physical\s+damage\s+reduction|hits?\s+ignore\s+armour|ignore\s+physical\s+damage\s+reduction/i,
    label: "Overwhelm Armour",
  },
  {
    regex: /penetrate\s+\d+%\s+(?:of\s+)?elemental\s+resistances|hits?\s+ignore\s+elemental\s+resistances/i,
    label: "Ignore/Penetrate Res",
  },
  { regex: /hits?\s+cannot\s+be\s+evaded/i, label: "Cannot Evade" },
  {
    regex: /hits?\s+cannot\s+be\s+blocked|-\d+%\s+to\s+block\s+chance/i,
    label: "Block Reduction",
  },
  {
    regex: /cannot\s+leech|life\s+and\s+mana\s+cannot\s+be\s+leeched|damage\s+cannot\s+be\s+leeched/i,
    label: "Cannot Leech",
  },
  {
    regex: /cannot\s+regenerate|no\s+regeneration|less\s+recovery\s+rate/i,
    label: "No/Less Regen",
  },
  { regex: /cannot\s+gain\s+flask\s+charges/i, label: "No Flask Charges" },
  { regex: /cannot\s+be\s+frozen|immune\s+to\s+freeze/i, label: "Cannot Be Frozen" },
  { regex: /cannot\s+be\s+stunned|immune\s+to\s+stun/i, label: "Cannot Be Stunned" },
  {
    regex: /cannot\s+be\s+critically\s+struck|immune\s+to\s+critical\s+(?:hits|strikes)|take\s+no\s+extra\s+damage\s+from\s+critical/i,
    label: "No Crit / Crit Immune",
  },
  {
    regex: /immune\s+to\s+(?:elemental\s+)?ailments|cannot\s+be\s+(?:ignited|shocked|poisoned|bled)/i,
    label: "Ailment Immune",
  },
  {
    regex: /monsters\s+always\s+(?:deal\s+)?critical|hits?\s+are\s+always\s+critical/i,
    label: "Always Crit",
  },
  {
    regex: /reflects?\s+\d+%\s+of\s+(?:physical|elemental)\s+damage/i,
    label: "Damage Reflect",
  },
];

const EXPEDITION_FACTION_PATTERNS = [
  "Knights of the Sun",
  "Black Scythe Mercenaries",
  "Druids of the Broken Circle",
  "Order of the Chalice",
];

const EXPEDITION_CURRENCY_RE =
  /^(?:(?:Lesser|Greater|Grand|Exceptional)\s+)?(?:Broken Circle|Black Scythe|Order|Sun)\s+Artifact$|^Exotic Coinage$|^Astragali$|^Burial Medallion$|^Scrap Metal$/i;

const CURRENCY_CLASS_RE =
  /\b(currency|stackable currency|essence|essences|rune|runes|soul core|soul cores|omen|omens|catalyst|catalysts|distilled|socketable|socketables|artifact|artifacts)\b/i;

export const CURRENCY_NAME_TO_RATE_KEY = {
  "exalted orb": "exalted",
  "chaos orb": "chaos",
  "divine orb": "divine",
  "mirror of kalandra": "mirror",
  "vaal orb": "vaal",
  "orb of alchemy": "alch",
  "regal orb": "regal",
  "orb of annulment": "annul",
  "orb of chance": "chance",
  "orb of augmentation": "aug",
  "orb of transmutation": "transmute"
};

export const lookupCurrencyRateKey = baseType => {
  const key = String(baseType || "").trim().toLowerCase();
  return CURRENCY_NAME_TO_RATE_KEY[key] || null;
};

export const parseStackSizeLine = line => {
  const m = String(line || "").match(/^Stack Size:\s*([\d,]+)(?:\s*\/\s*([\d,]+))?/i);
  if (!m) return null;
  const current = Number(m[1].replace(/,/g, ""));
  const max = m[2] ? Number(m[2].replace(/,/g, "")) : null;
  if (!Number.isFinite(current) || current < 0) return null;
  return { current, max: Number.isFinite(max) ? max : null };
};

export const detectExpeditionHazards = allMods => {
  const mods = Array.isArray(allMods) ? allMods : [];
  const found = [];
  const seen = new Set();
  for (const mod of mods) {
    const text = String(mod || "");
    for (const rule of EXPEDITION_HAZARD_PATTERNS) {
      if (rule.regex.test(text) && !seen.has(rule.label)) {
        seen.add(rule.label);
        found.push(rule.label);
      }
    }
  }
  return found;
};

export const detectDangerousMapMods = (itemClass, allMods) => {
  const isMapLike = /(waystone|map|tablet|logbook)/i.test(String(itemClass || ""));
  const mods = Array.isArray(allMods) ? allMods : [];
  const found = [];
  const seen = new Set();

  for (const mod of mods) {
    for (const rule of DANGEROUS_MAP_MOD_PATTERNS) {
      if (rule.regex.test(mod)) {
        // Non-map items shouldn't trigger generic damage/crit patterns unless map-like or reflect/max-res
        if (!isMapLike && !/(Reflect|Regen|Max Resistances|Curse)/i.test(rule.label)) {
          continue;
        }
        if (!seen.has(rule.label)) {
          seen.add(rule.label);
          found.push(rule.label);
        }
      }
    }
  }
  return found;
};

export const computeRollPct = (value, rollRange) => {
  if (!rollRange || !Number.isFinite(Number(value))) return null;
  const ranges = [...String(rollRange).matchAll(/(-?\d+(?:\.\d+)?)\s*-\s*(-?\d+(?:\.\d+)?)/g)];
  if (ranges.length === 0) return null;
  const avgMin = ranges.reduce((s, m) => s + Number(m[1]), 0) / ranges.length;
  const avgMax = ranges.reduce((s, m) => s + Number(m[2]), 0) / ranges.length;
  if (!Number.isFinite(avgMin) || !Number.isFinite(avgMax)) return null;
  if (avgMin === avgMax) return 100;
  const pct = Math.round(((Number(value) - avgMin) / (avgMax - avgMin)) * 100);
  return Math.max(0, Math.min(100, pct));
};

export const getAffixCaps = (itemClass, rarity) => {
  if (rarity === "Magic") return { maxP: 1, maxS: 1 };
  if (rarity === "Rare") {
    if (/jewel|tablet/i.test(String(itemClass || ""))) {
      return { maxP: 2, maxS: 2 };
    }
    return { maxP: 3, maxS: 3 };
  }
  return { maxP: 0, maxS: 0 };
};

const stripModTag = line =>
  cleanPoe2ModText(
    String(line || "")
      .replace(
        /\s*\((implicit|crafted|fractured|enchant|desecrated|rune|augmented|unmet)\)\s*$/gi,
        ""
      )
      .trim()
  );

const isNoiseLine = line =>
  !line ||
  line.startsWith("{") ||
  line.startsWith("--------") ||
  /^Item Class:/i.test(line) ||
  /^Rarity:/i.test(line) ||
  /^Item Level:/i.test(line) ||
  /^Area Level:/i.test(line) ||
  /^Stack Size:/i.test(line) ||
  /^Requirements:/i.test(line) ||
  /^(Level|Str|Dex|Int|Strength|Dexterity|Intelligence):/i.test(line) ||
  /^Sockets:/i.test(line) ||
  /^Quality:/i.test(line) ||
  /^(Armour|Evasion Rating|Energy Shield|Spirit|Physical Damage|Elemental Damage|Critical Hit Chance|Attacks per Second|Weapon Range|Block Chance):/i.test(line) ||
  /^(Corrupted|Unidentified|Mirrored|Split|Note:)/i.test(line) ||
  /^(Place into|Take this item to|Can be used in|Right click)/i.test(line);

export const parseClipboardItemText = rawText => {
  if (typeof rawText !== "string" || !rawText.trim()) {
    return null;
  }

  const normalized = rawText.replace(/\r\n/g, "\n").trim();
  if (
    !/^Rarity:/m.test(normalized) &&
    !/^Item Class:/m.test(normalized) &&
    !/^Expedition Remnant\b/im.test(normalized)
  ) {
    return null;
  }

  const sections = normalized
    .split(/\n-{5,}\n/)
    .map(sec =>
      sec
        .split("\n")
        .map(l => l.trim())
        .filter(Boolean)
    )
    .filter(sec => sec.length > 0);

  if (sections.length === 0) return null;

  const headerLines = sections[0];
  let itemClass = "";
  let rarity = "Normal";
  const nameLines = [];

  for (const line of headerLines) {
    if (/^Item Class:\s*/i.test(line)) {
      itemClass = line.replace(/^Item Class:\s*/i, "").trim();
    } else if (/^Rarity:\s*/i.test(line)) {
      rarity = line.replace(/^Rarity:\s*/i, "").trim();
    } else {
      nameLines.push(line);
    }
  }

  const name = nameLines.length >= 2 ? nameLines[0] : "";
  const baseType =
    nameLines.length >= 2 ? nameLines[1] : nameLines[0] || "";

  let ilvl = null;
  let areaLevel = null;
  let reqLevel = null;
  let stackSize = null;
  let stackMax = null;
  let corrupted = false;
  let mirrored = false;
  let unmodifiable = false;
  let sanctified = false;
  let armour = null;
  let evasion = null;
  let energyShield = null;
  let spiritBase = null;
  let physAvg = 0;
  let eleAvg = 0;
  let chaosAvg = 0;
  let aps = null;
  let prefixCount = 0;
  let suffixCount = 0;

  const enchantMods = [];
  const implicitMods = [];
  const fracturedMods = [];
  const desecratedMods = [];
  const explicitMods = [];
  const craftedMods = [];
  const expeditionFactions = [];
  const modTiers = {};
  const modRollRanges = {};
  const modRollPcts = {};

  for (let sIdx = 1; sIdx < sections.length; sIdx += 1) {
    const lines = sections[sIdx];
    const hasImplicitTag =
      lines.some(l => /\(implicit\)$/i.test(l)) ||
      lines.some(l => /^\{\s*Implicit Modifier/i.test(l));
    const hasEnchantTag =
      lines.some(l => /\(enchant\)$/i.test(l)) ||
      lines.some(l => /^\{\s*Enchant Modifier/i.test(l));
    let pendingTier = null;

    for (const line of lines) {
      if (/^\{\s*Prefix Modifier/i.test(line)) {
        prefixCount += 1;
        const tM = line.match(/\(Tier:\s*(\d+)\)/i);
        pendingTier = tM ? `P${tM[1]}` : "P";
        continue;
      }
      if (/^\{\s*Suffix Modifier/i.test(line)) {
        suffixCount += 1;
        const tM = line.match(/\(Tier:\s*(\d+)\)/i);
        pendingTier = tM ? `S${tM[1]}` : "S";
        continue;
      }
      if (/^\{\s*(Implicit|Enchant|Crafted|Fractured)/i.test(line)) {
        pendingTier = null;
        continue;
      }

      const stackM = parseStackSizeLine(line);
      if (stackM) {
        stackSize = stackM.current;
        stackMax = stackM.max;
        continue;
      }
      const ilvlM = line.match(/^Item Level:\s*(\d+)/i);
      if (ilvlM) {
        ilvl = Number(ilvlM[1]);
        continue;
      }
      const areaLvlM = line.match(/^Area Level:\s*(\d+)/i);
      if (areaLvlM) {
        areaLevel = Number(areaLvlM[1]);
        continue;
      }
      const matchedFaction = EXPEDITION_FACTION_PATTERNS.find(
        f => f.toLowerCase() === line.toLowerCase()
      );
      if (matchedFaction) {
        if (!expeditionFactions.includes(matchedFaction)) {
          expeditionFactions.push(matchedFaction);
        }
        continue;
      }
      const reqM = line.match(/^Level:\s*(\d+)/i);
      if (reqM) {
        reqLevel = Number(reqM[1]);
        continue;
      }
      if (/^Corrupted$/i.test(line)) {
        corrupted = true;
        continue;
      }
      if (/^Mirrored$/i.test(line)) {
        mirrored = true;
        continue;
      }
      if (/^Unmodifiable$/i.test(line)) {
        unmodifiable = true;
        continue;
      }
      if (/^Sanctified$/i.test(line)) {
        sanctified = true;
        continue;
      }
      const arM = line.match(/^Armour:\s*(\d+)/i);
      if (arM) {
        armour = Number(arM[1]);
        continue;
      }
      const evM = line.match(/^Evasion Rating:\s*(\d+)/i);
      if (evM) {
        evasion = Number(evM[1]);
        continue;
      }
      const esM = line.match(/^Energy Shield:\s*(\d+)/i);
      if (esM) {
        energyShield = Number(esM[1]);
        continue;
      }
      const spM = line.match(/^Spirit:\s*(\d+)/i);
      if (spM) {
        spiritBase = Number(spM[1]);
        continue;
      }
      if (/^Physical Damage:/i.test(line)) {
        physAvg = parseDamageRangeAvg(line);
        continue;
      }
      if (/^Elemental Damage:/i.test(line)) {
        eleAvg = parseDamageRangeAvg(line);
        continue;
      }
      if (/^Chaos Damage:/i.test(line)) {
        chaosAvg = parseDamageRangeAvg(line);
        continue;
      }
      const apsM = line.match(/^Attacks per Second:\s*(\d+(?:\.\d+)?)/i);
      if (apsM) {
        aps = Number(apsM[1]);
        continue;
      }

      if (isNoiseLine(line)) continue;

      const rollRange = extractModRollRange(line);
      const cleanMod = stripModTag(line);
      if (rollRange) {
        modRollRanges[cleanMod] = rollRange;
        const nums = cleanMod.match(/-?\d+(?:\.\d+)?/g);
        if (nums && nums.length > 0) {
          const parsedNums = nums.map(Number).filter(Number.isFinite);
          if (parsedNums.length > 0) {
            const avgVal = parsedNums.reduce((a, b) => a + b, 0) / parsedNums.length;
            const pct = computeRollPct(avgVal, rollRange);
            if (pct !== null) modRollPcts[cleanMod] = pct;
          }
        }
      }
      if (/\(enchant\)$/i.test(line) || hasEnchantTag) {
        enchantMods.push(cleanMod);
        pendingTier = null;
      } else if (/\(implicit\)$/i.test(line) || hasImplicitTag) {
        implicitMods.push(cleanMod);
        pendingTier = null;
      } else if (/\(fractured\)$/i.test(line)) {
        fracturedMods.push(cleanMod);
        if (pendingTier) modTiers[cleanMod] = pendingTier;
      } else if (/\(desecrated\)$/i.test(line)) {
        desecratedMods.push(cleanMod);
        modTiers[cleanMod] = pendingTier || "DESC";
        pendingTier = null;
      } else if (/\(crafted\)$/i.test(line)) {
        craftedMods.push(cleanMod);
        modTiers[cleanMod] = "CRAFT";
        pendingTier = null;
      } else {
        explicitMods.push(cleanMod);
        if (pendingTier) modTiers[cleanMod] = pendingTier;
      }
    }
  }

  const allMods = [
    ...enchantMods,
    ...implicitMods,
    ...fracturedMods,
    ...desecratedMods,
    ...explicitMods,
    ...craftedMods,
  ];
  const summary = extractSummaryFeaturesFromMods(allMods);

  const isUnmodifiable = corrupted || mirrored || unmodifiable || sanctified;
  const { maxP, maxS } = getAffixCaps(itemClass, rarity);
  const hasAffixData = maxP > 0 && (prefixCount > 0 || suffixCount > 0);
  const emptyPrefixes = isUnmodifiable
    ? 0
    : hasAffixData
      ? Math.max(0, maxP - prefixCount)
      : null;
  const emptySuffixes = isUnmodifiable
    ? 0
    : hasAffixData
      ? Math.max(0, maxS - suffixCount)
      : null;

  const weaponDps =
    aps && (physAvg > 0 || eleAvg > 0 || chaosAvg > 0)
      ? {
          pDps: Math.round(physAvg * aps * 10) / 10,
          eDps: Math.round(eleAvg * aps * 10) / 10,
          cDps: Math.round(chaosAvg * aps * 10) / 10,
          totalDps: Math.round((physAvg + eleAvg + chaosAvg) * aps * 10) / 10,
          aps,
        }
      : null;

  const isExpeditionCurrency = EXPEDITION_CURRENCY_RE.test(baseType);
  const isCurrency =
    rarity.toLowerCase() === "currency" ||
    isExpeditionCurrency ||
    CURRENCY_CLASS_RE.test(itemClass) ||
    Boolean(lookupCurrencyRateKey(baseType));
  const isExpedition =
    isExpeditionCurrency ||
    /expedition/i.test(itemClass) ||
    /expedition/i.test(baseType) ||
    /expedition/i.test(name) ||
    expeditionFactions.length > 0;

  const dangerousMods = detectDangerousMapMods(itemClass, allMods);
  const expeditionWarnings = detectExpeditionHazards(allMods);

  return {
    rawText: normalized,
    itemClass,
    rarity: isCurrency && rarity === "Normal" && !isExpeditionCurrency ? "Currency" : rarity,
    name,
    itemName: name || baseType || "Unknown Item",
    baseType,
    itemTitle: [name, baseType].filter(Boolean).join(" ") || "Unknown Item",
    ilvl,
    areaLevel,
    reqLevel,
    stackSize,
    stackMax,
    corrupted,
    mirrored,
    unmodifiable,
    sanctified,
    armour,
    evasion,
    energyShield,
    spiritBase,
    weaponDps,
    isCurrency,
    isExpedition,
    isExpeditionCurrency,
    expeditionFactions,
    expeditionWarnings,
    dangerousMods,
    enchantMods,
    implicitMods,
    fracturedMods,
    desecratedMods,
    explicitMods,
    craftedMods,
    modTiers,
    modRollRanges,
    modRollPcts,
    mods: allMods,
    emptyPrefixes,
    emptySuffixes,
    detectedGame: detectGameFromItemText(normalized),
    ...summary,
  };
};

/**
 * Converts an already-fetched Live Feed listing item into the same unified
 * shape expected by statMatcher and pricePredictor.
 */
export const itemFromLiveListing = listingItem => {
  const mods = Array.isArray(listingItem?.mods) ? listingItem.mods : [];
  const summary = extractSummaryFeaturesFromMods(mods);
  const rarityMap = {
    0: "Normal",
    1: "Magic",
    2: "Rare",
    3: "Unique",
    4: "Gem",
    5: "Currency",
  };
  const rarity = rarityMap[listingItem?.frameType] || "Rare";

  const modTiers = {};
  const modRollRanges = {};
  if (Array.isArray(listingItem?.explicitModsDetailed)) {
    for (const m of listingItem.explicitModsDetailed) {
      if (m?.text && m?.tier) modTiers[m.text] = m.tier;
      if (m?.text && (m?.rollRange || m?.range)) {
        modRollRanges[m.text] = m.rollRange || m.range;
      }
    }
  }

  return {
    rawText: "",
    itemClass: "",
    rarity,
    name: rarity === "Unique" ? listingItem?.itemTitle || "" : "",
    baseType: listingItem?.itemTitle || "",
    itemTitle: listingItem?.itemTitle || "Unknown Item",
    ilvl: listingItem?.ilvl ?? null,
    reqLevel: listingItem?.reqLevel ?? null,
    corrupted: Boolean(listingItem?.corrupted),
    enchantMods: listingItem?.enchantMods || [],
    implicitMods: listingItem?.implicitMods || [],
    fracturedMods: listingItem?.fracturedMods || [],
    explicitMods: Array.isArray(listingItem?.explicitModsDetailed)
      ? listingItem.explicitModsDetailed.map(m => m.text)
      : mods,
    craftedMods: listingItem?.craftedMods || [],
    modTiers,
    modRollRanges,
    mods,
    emptyPrefixes: listingItem?.emptyPrefixes ?? null,
    emptySuffixes: listingItem?.emptySuffixes ?? null,
    detectedGame: listingItem?.game || null,
    listedPriceAmount: listingItem?.priceAmount ?? null,
    listedPriceCurrency: listingItem?.priceCurrency || "",
    ...summary,
  };
};
