const escapeRegex = str => str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Indexes GGG's /api/trade[2]/data/items response into a longest-first
 * lookup structure so Magic/Superior/Corrupted names resolve their exact
 * canonical GGG base type (e.g. "Bountiful Ritual Tablet of the Dogma" -> "Ritual Tablet").
 */
export const buildBaseTypeIndex = itemsGroups => {
  const seen = new Set();
  const types = [];

  for (const group of Array.isArray(itemsGroups) ? itemsGroups : []) {
    for (const entry of Array.isArray(group?.entries) ? group.entries : []) {
      const typeName = String(entry?.type || "").trim();
      if (!typeName) continue;
      const key = typeName.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      types.push({
        canonical: typeName,
        lower: key,
        regex: new RegExp(`(?:^|\\s)${escapeRegex(typeName)}(?:$|\\s)`, "i"),
      });
    }
  }

  // Longest base types first so "Expert Dualstring Bow" beats "Dualstring Bow"
  types.sort((a, b) => b.canonical.length - a.canonical.length);

  const exactMap = new Map(types.map(t => [t.lower, t.canonical]));
  return { types, exactMap };
};

export const resolveCanonicalBaseType = (rawName, baseTypeIndex) => {
  const input = String(rawName || "").trim();
  if (!input || !baseTypeIndex?.exactMap) return null;

  const direct = baseTypeIndex.exactMap.get(input.toLowerCase());
  if (direct) return direct;

  const cleaned = input
    .replace(/^(Superior|Synthesised|Blighted|Blight-ravaged|Anomalous|Divergent|Phantasmal)\s+/i, "")
    .trim();

  const cleanedDirect = baseTypeIndex.exactMap.get(cleaned.toLowerCase());
  if (cleanedDirect) return cleanedDirect;

  for (const item of baseTypeIndex.types || []) {
    if (item.canonical.length > cleaned.length) continue;
    if (item.regex.test(cleaned)) {
      return item.canonical;
    }
  }

  return null;
};
