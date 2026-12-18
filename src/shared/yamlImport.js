import yaml from "js-yaml";
import { parseTradeUrl } from "./tradeUrl.js";

export const parseSearchesYaml = yamlText => {
  const parsed = yaml.load(yamlText);
  if (!parsed || typeof parsed !== "object" || !parsed.pathofexilecom) {
    throw new Error(
      "Invalid YAML format: expected top-level 'pathofexilecom:' mapping."
    );
  }

  const entries = Object.entries(parsed.pathofexilecom);
  const valid = [];
  const invalid = [];

  for (const [rawUrl, rawName] of entries) {
    const info = parseTradeUrl(rawUrl);
    if (!info) {
      invalid.push({ searchUrl: rawUrl, name: String(rawName || "") });
      continue;
    }

    valid.push({
      searchUrl: rawUrl.trim(),
      name: String(rawName || info.searchId),
      game: info.game,
      league: decodeURIComponent(info.league),
    });
  }

  return { valid, invalid };
};

export const exportSearchesYaml = searches => {
  const mapping = {};
  for (const item of searches) {
    if (item && item.searchUrl) {
      mapping[item.searchUrl] = item.name || item.searchUrl;
    }
  }

  return yaml.dump({ pathofexilecom: mapping }, { lineWidth: -1 });
};
