import { computeRollPct } from "./itemTextParser.js";

const DEFENSE_LABEL_MAP = {
  armour: "Armour",
  evasion: "Evasion",
  energyShield: "Energy Shield",
};

const ITEM_CLASS_TO_CATEGORY = {
  ring: "accessory.ring",
  rings: "accessory.ring",
  amulet: "accessory.amulet",
  amulets: "accessory.amulet",
  belt: "accessory.belt",
  belts: "accessory.belt",
  boots: "armour.boots",
  gloves: "armour.gloves",
  helmet: "armour.helmet",
  helmets: "armour.helmet",
  "body armour": "armour.chest",
  "body armours": "armour.chest",
  shield: "armour.shield",
  shields: "armour.shield",
  buckler: "armour.buckler",
  bucklers: "armour.buckler",
  foci: "armour.focus",
  focus: "armour.focus",
  quiver: "armour.quiver",
  quivers: "armour.quiver",
  bow: "weapon.bow",
  bows: "weapon.bow",
  crossbow: "weapon.crossbow",
  crossbows: "weapon.crossbow",
  wand: "weapon.wand",
  wands: "weapon.wand",
  staff: "weapon.staff",
  staves: "weapon.staff",
  quarterstaff: "weapon.warstaff",
  quarterstaves: "weapon.warstaff",
  sceptre: "weapon.sceptre",
  sceptres: "weapon.sceptre",
  spear: "weapon.spear",
  spears: "weapon.spear",
  jewel: "jewel",
  jewels: "jewel",
  tablet: "map.tablet",
  tablets: "map.tablet",
  waystone: "map.waystone",
  waystones: "map.waystone",
  "expedition logbook": "map.logbook",
  "expedition logbooks": "map.logbook",
  charm: "flask",
  charms: "flask",
};

const normalizeTemplateKey = text =>
  String(text || "")
    .toLowerCase()
    .replace(/[+-]?\d+(?:\.\d+)?/g, "#")
    .replace(/\+#/g, "#")
    .replace(/\s+/g, " ")
    .trim();

const extractNumbers = text => {
  const matches = String(text || "").match(/-?\d+(?:\.\d+)?/g);
  return matches ? matches.map(Number).filter(Number.isFinite) : [];
};

const LOCAL_DEFENSE_PCT_RE =
  /^\+?\d+(?:\.\d+)?%\s+increased\s+((?:armour|evasion(?:\s+rating)?|energy\s+shield)(?:(?:\s*,\s*|\s+and\s+)(?:armour|evasion(?:\s+rating)?|energy\s+shield))*)(?:\s*\(local\))?$/i;
const LOCAL_DEFENSE_FLAT_RE =
  /^\+\d+(?:\.\d+)?\s+to\s+(maximum\s+energy\s+shield|armour|evasion(?:\s+rating)?)(?:\s*\(local\))?$/i;
const LOCAL_PHYS_PCT_RE =
  /^\+?\d+(?:\.\d+)?%\s+increased\s+physical\s+damage(?:\s*\(local\))?$/i;
const LOCAL_ADDS_DMG_RE =
  /^adds\s+\d+(?:\.\d+)?\s+to\s+\d+(?:\.\d+)?\s+(?:physical|fire|cold|lightning|chaos)\s+damage(?:\s*\(local\))?$/i;

export const getLocalDefenseTypes = modText => {
  const t = String(modText || "").trim();
  const match = t.match(LOCAL_DEFENSE_PCT_RE) || t.match(LOCAL_DEFENSE_FLAT_RE);
  if (!match) return [];
  const body = match[1].toLowerCase();
  const types = [];
  if (body.includes("armour")) types.push("armour");
  if (body.includes("evasion")) types.push("evasion");
  if (body.includes("energy shield")) types.push("energyShield");
  return types;
};

export const isLocalDefenseMod = modText => getLocalDefenseTypes(modText).length > 0;

export const isLocalWeaponDamageMod = modText => {
  const t = String(modText || "").trim();
  return LOCAL_PHYS_PCT_RE.test(t) || LOCAL_ADDS_DMG_RE.test(t);
};

export const getItemTopDps = parsedItem => {
  const w = parsedItem?.weaponDps;
  if (!w) return 0;
  if (Number(w.totalDps) > 0) return Number(w.totalDps);
  const summed = (Number(w.pDps) || 0) + (Number(w.eDps) || 0) + (Number(w.cDps) || 0);
  return summed > 0 ? Math.round(summed * 10) / 10 : 0;
};

export const getItemLocalDefenseTypes = (parsedItem, matchedStats = []) => {
  const found = new Set();
  const mods = [
    ...(parsedItem?.explicitMods || []),
    ...(parsedItem?.fracturedMods || []),
    ...(parsedItem?.craftedMods || []),
  ];
  const list = mods.length > 0 ? mods : parsedItem?.mods || [];
  for (const modText of list) {
    for (const defType of getLocalDefenseTypes(modText)) {
      found.add(defType);
    }
  }
  for (const stat of Array.isArray(matchedStats) ? matchedStats : []) {
    for (const defType of getLocalDefenseTypes(stat?.text)) {
      found.add(defType);
    }
  }
  return found;
};

const computeModWeight = text => {
  const t = String(text || "").toLowerCase();
  if (/level of all .*skills?/i.test(t)) return 100;
  if (/movement speed/i.test(t)) return 95;
  if (/to spirit\b/i.test(t)) return 92;
  if (/total elemental resistance/i.test(t)) return 90;
  if (/to maximum life/i.test(t)) return 88;
  if (/to maximum energy shield|increased energy shield/i.test(t)) return 85;
  if (/rarity of items found/i.test(t)) return 82;
  if (/chaos resistance/i.test(t)) return 80;
  if (/critical (hit|strike) (chance|damage|multiplier)/i.test(t)) return 78;
  if (/(attack|cast) speed/i.test(t)) return 76;
  if (/to all elemental resistances/i.test(t)) return 74;
  if (/to (fire|cold|lightning) resistance/i.test(t)) return 62;
  if (/to all attributes|to (strength|dexterity|intelligence)/i.test(t)) return 58;
  return 40;
};

/**
 * Indexes GGG's /api/trade[2]/data/stats response into a fast normalized Map.
 */
export const buildStatIndex = statsGroups => {
  const byKey = new Map();
  const pseudoIds = new Map();

  for (const group of Array.isArray(statsGroups) ? statsGroups : []) {
    const groupId = group?.id || "";
    for (const entry of Array.isArray(group?.entries) ? group.entries : []) {
      if (!entry?.id || !entry?.text) continue;
      if (groupId === "pseudo") {
        pseudoIds.set(entry.id, entry.text);
      }
      const key = normalizeTemplateKey(entry.text);
      if (!byKey.has(key)) {
        byKey.set(key, []);
      }
      byKey.get(key).push({
        id: entry.id,
        text: entry.text,
        group: groupId,
      });
    }
  }

  return { byKey, pseudoIds };
};

export const matchItemModsToStats = (parsedItem, statIndex) => {
  if (!parsedItem || !statIndex?.byKey) return [];
  if (
    parsedItem.isCurrency ||
    parsedItem.rarity === "Currency" ||
    parsedItem.isExpeditionCurrency
  ) {
    return [];
  }

  const matched = [];
  const seenStatIds = new Set();

  // Add Pseudo Total Elemental Resistance when available and item has Ele Res
  if (
    parsedItem.totalEleRes > 0 &&
    statIndex.pseudoIds?.has("pseudo.pseudo_total_elemental_resistance")
  ) {
    matched.push({
      statId: "pseudo.pseudo_total_elemental_resistance",
      text: `+${parsedItem.totalEleRes}% total Elemental Resistance`,
      value: parsedItem.totalEleRes,
      weight: 90,
      enabled: true,
      isPseudo: true,
    });
    seenStatIds.add("pseudo.pseudo_total_elemental_resistance");
  }

  const candidateEntries = [
    ...(parsedItem.explicitMods || []).map(text => ({ text, modType: "explicit" })),
    ...(parsedItem.fracturedMods || []).map(text => ({ text, modType: "fractured" })),
    ...(parsedItem.desecratedMods || []).map(text => ({ text, modType: "desecrated" })),
    ...(parsedItem.craftedMods || []).map(text => ({ text, modType: "crafted" })),
    ...(parsedItem.implicitMods || []).map(text => ({ text, modType: "implicit" })),
    ...(parsedItem.enchantMods || []).map(text => ({ text, modType: "enchant" })),
  ];

  const activeDefenseTypes = new Set();
  if (Number(parsedItem.armour) > 0) activeDefenseTypes.add("armour");
  if (Number(parsedItem.evasion) > 0) activeDefenseTypes.add("evasion");
  if (Number(parsedItem.energyShield) > 0) activeDefenseTypes.add("energyShield");
  const hasTopDps = getItemTopDps(parsedItem) > 0;

  for (const { text: modText, modType } of candidateEntries) {
    const key = normalizeTemplateKey(modText);
    const candidates = statIndex.byKey.get(key);
    if (!candidates || candidates.length === 0) continue;

    const preferredGroup =
      modType === "implicit"
        ? "implicit"
        : modType === "enchant"
          ? "enchant"
          : modType === "fractured"
            ? "fractured"
            : modType === "desecrated"
              ? "desecrated"
              : modType === "crafted"
                ? "crafted"
                : "explicit";

    const exactMatch = candidates.find(c => c.group === preferredGroup);
    const explicitMatch = candidates.find(c => c.group === "explicit");
    const chosen = exactMatch || explicitMatch || candidates[0];
    if (seenStatIds.has(chosen.id)) continue;
    seenStatIds.add(chosen.id);

    const nums = extractNumbers(modText);
    const avgVal =
      nums.length > 0
        ? Math.round(nums.reduce((a, b) => a + b, 0) / nums.length)
        : null;

    // If pseudo ele res is already added, don't auto-enable individual ele res mods
    const isIndividualEleRes =
      /to (all elemental|fire|cold|lightning) resist/i.test(modText) &&
      seenStatIds.has("pseudo.pseudo_total_elemental_resistance");

    const localDefenseTypes = getLocalDefenseTypes(modText);
    const matchedActiveDefenses = localDefenseTypes.filter(t => activeDefenseTypes.has(t));
    const isSuppressedLocalDefense = matchedActiveDefenses.length > 0;
    const isSuppressedLocalWeapon = hasTopDps && isLocalWeaponDamageMod(modText);

    let includedIn = null;
    if (isSuppressedLocalDefense) {
      includedIn = `Included in ${matchedActiveDefenses.map(t => DEFENSE_LABEL_MAP[t] || t).join(" & ")}`;
    } else if (isSuppressedLocalWeapon) {
      includedIn = "Included in DPS";
    } else if (isIndividualEleRes) {
      includedIn = "Included in Total Ele Res";
    }

    const tier =
      modType === "implicit"
        ? "IMP"
        : modType === "enchant"
          ? "ENC"
          : parsedItem.modTiers?.[modText] ||
            (modType === "fractured"
              ? "FRAC"
              : modType === "desecrated"
                ? "DESC"
                : modType === "crafted"
                  ? "CRAFT"
                  : null);

    const rollRange = parsedItem.modRollRanges?.[modText] || null;
    const rollPct =
      Number.isFinite(parsedItem.modRollPcts?.[modText])
        ? parsedItem.modRollPcts[modText]
        : rollRange && avgVal !== null
          ? computeRollPct(avgVal, rollRange)
          : null;

    const baseWeight = computeModWeight(modText);
    const weight =
      modType === "implicit" || modType === "enchant"
        ? Math.max(35, baseWeight - 12)
        : baseWeight;

    matched.push({
      statId: chosen.id,
      exactStatId: (exactMatch || chosen).id,
      explicitStatId: (explicitMatch || chosen).id,
      text: modText,
      value: avgVal,
      weight,
      tier,
      rollRange,
      rollPct,
      includedIn,
      modType,
      isLocalDefense: isSuppressedLocalDefense,
      isLocalWeaponDamage: isSuppressedLocalWeapon,
      enabled:
        !isIndividualEleRes &&
        !isSuppressedLocalDefense &&
        !isSuppressedLocalWeapon &&
        modType !== "implicit" &&
        modType !== "enchant",
      isPseudo: false,
    });
  }

  // Sort by importance weight descending.
  // For Unique items, leave mods unchecked by default so base price loads instantly (user can click any roll to filter).
  matched.sort((a, b) => b.weight - a.weight);
  if (parsedItem?.rarity === "Unique") {
    return matched.map(m => ({ ...m, enabled: false }));
  }

  let enabledCount = 0;
  return matched.map(m => {
    if (m.enabled && enabledCount < 4) {
      enabledCount += 1;
      return m;
    }
    return { ...m, enabled: false };
  });
};

const buildMinMax = (minRaw, maxRaw) => {
  const out = {};
  if (minRaw !== undefined && minRaw !== null && minRaw !== "") {
    const n = Number(minRaw);
    if (Number.isFinite(n)) out.min = n;
  }
  if (maxRaw !== undefined && maxRaw !== null && maxRaw !== "") {
    const n = Number(maxRaw);
    if (Number.isFinite(n)) out.max = n;
  }
  return Object.keys(out).length > 0 ? out : null;
};

export const buildTradeSearchQuery = (
  parsedItem,
  matchedStats = [],
  { game = "poe2", relaxFactor = 0.8, customFilters = null, searchOptions = null } = {}
) => {
  const opts = searchOptions || {};
  const exactModTypes = opts.exactModTypes !== false;
  const filtersToUse = Array.isArray(customFilters)
    ? customFilters.filter(f => f.enabled)
    : matchedStats.filter(f => f.enabled);

  const statFilters = filtersToUse.map(f => {
    const minVal =
      f.min !== undefined && f.min !== null && f.min !== ""
        ? Number(f.min)
        : Number.isFinite(f.value) && f.value > 0
          ? Math.max(1, Math.floor(f.value * relaxFactor))
          : undefined;
    const maxVal =
      f.max !== undefined && f.max !== null && f.max !== ""
        ? Number(f.max)
        : undefined;

    const value = {};
    if (Number.isFinite(minVal)) value.min = minVal;
    if (Number.isFinite(maxVal)) value.max = maxVal;

    const isSpecialModType =
      f.modType === "fractured" || f.modType === "desecrated" || f.modType === "crafted";
    const resolvedStatId =
      !exactModTypes && isSpecialModType && f.explicitStatId
        ? f.explicitStatId
        : exactModTypes && f.exactStatId
          ? f.exactStatId
          : f.statId;

    return {
      id: resolvedStatId,
      value,
      disabled: false,
    };
  });

  const statusOption = opts.status || (game === "poe2" ? "securable" : "online");

  const query = {
    status: { option: statusOption },
    stats: [{ type: "and", filters: statFilters }],
  };

  const filters = {};
  const ensureFilterGroup = groupName => {
    if (!filters[groupName]) {
      filters[groupName] = { filters: {} };
    }
    return filters[groupName].filters;
  };

  const isCurrencyItem = Boolean(
    parsedItem?.isCurrency ||
      parsedItem?.rarity === "Currency" ||
      parsedItem?.isExpeditionCurrency
  );
  if (parsedItem?.rarity === "Unique" && parsedItem.name && parsedItem.baseType) {
    query.name = parsedItem.name;
    query.type = parsedItem.baseType;
  } else if (opts.forceBaseType && (parsedItem?.resolvedBaseType || parsedItem?.baseType)) {
    query.type = parsedItem.resolvedBaseType || parsedItem.baseType;
  } else if (
    (isCurrencyItem || parsedItem?.rarity === "Gem") &&
    (parsedItem.resolvedBaseType || parsedItem.baseType)
  ) {
    query.type = parsedItem.resolvedBaseType || parsedItem.baseType;
  } else if (parsedItem?.baseTypeResolved && parsedItem?.resolvedBaseType) {
    query.type = parsedItem.resolvedBaseType;
  } else {
    const category =
      ITEM_CLASS_TO_CATEGORY[String(parsedItem?.itemClass || "").toLowerCase()];
    if (category) {
      ensureFilterGroup("type_filters").category = { option: category };
    } else if (parsedItem?.baseType && parsedItem?.rarity !== "Magic") {
      query.type = parsedItem.baseType;
    }
  }

  // Property filters: Rarity (omit for Currency — GGG rejects rarity: "currency"), iLvl
  if (
    opts.rarity &&
    opts.rarity !== "any" &&
    opts.rarity !== "currency" &&
    !isCurrencyItem
  ) {
    ensureFilterGroup("type_filters").rarity = { option: opts.rarity };
  }
  if (opts.ilvl?.enabled) {
    const range = buildMinMax(opts.ilvl.min, opts.ilvl.max);
    if (range) ensureFilterGroup("type_filters").ilvl = range;
  }

  // Requirements: Required Level
  if (opts.reqLevel?.enabled) {
    const range = buildMinMax(opts.reqLevel.min, opts.reqLevel.max);
    if (range) ensureFilterGroup("req_filters").lvl = range;
  }

  // Misc: Corrupted / Modifiable
  if (opts.corrupted === "true" || opts.corrupted === "false") {
    ensureFilterGroup("misc_filters").corrupted = { option: opts.corrupted };
  }

  // Equipment / Armour / Weapon filters
  const eq = opts.equipment || {};
  const isPoe2 = game === "poe2";
  const applyEqRange = (key, poe2Field, poe1Group, poe1Field) => {
    if (!eq[key]?.enabled) return;
    const range = buildMinMax(eq[key].min, eq[key].max);
    if (!range) return;
    if (isPoe2) {
      ensureFilterGroup("equipment_filters")[poe2Field] = range;
    } else if (poe1Group && poe1Field) {
      ensureFilterGroup(poe1Group)[poe1Field] = range;
    }
  };

  applyEqRange("armour", "ar", "armour_filters", "ar");
  applyEqRange("evasion", "ev", "armour_filters", "ev");
  applyEqRange("energyShield", "es", "armour_filters", "es");
  applyEqRange("spirit", "spirit", null, null);
  applyEqRange("dps", "dps", "weapon_filters", "dps");

  // Trade toolbar filters: Currency & Indexed time
  if (opts.currency && opts.currency !== "any") {
    ensureFilterGroup("trade_filters").price = { option: opts.currency };
  }
  if (opts.indexed && opts.indexed !== "any") {
    ensureFilterGroup("trade_filters").indexed = { option: opts.indexed };
  }

  if (Object.keys(filters).length > 0) {
    query.filters = filters;
  }

  return {
    query,
    sort: { price: "asc" },
  };
};
