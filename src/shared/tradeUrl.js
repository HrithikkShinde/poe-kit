import { BASE_URLS, GAMES } from "./constants.js";

const ALLOWED_HOSTS = new Set([
  "pathofexile.com",
  "www.pathofexile.com",
  "pathofexile2.com",
  "www.pathofexile2.com",
]);

/**
 * Parse a PoE 1 or PoE 2 trade search URL.
 * Supports:
 *   https://www.pathofexile.com/trade/search/{league}/{searchId}[/live]
 *   https://www.pathofexile.com/trade2/search/poe2/{league}/{searchId}[/live]
 *   https://pathofexile2.com/trade/search/poe2/{league}/{searchId}[/live]
 */
export const parseTradeUrl = rawUrl => {
  if (typeof rawUrl !== "string" || !rawUrl.trim()) {
    return null;
  }

  let parsed;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return null;
  }

  if (!ALLOWED_HOSTS.has(parsed.hostname.toLowerCase())) {
    return null;
  }

  const segments = parsed.pathname.split("/").filter(Boolean);

  // PoE 2: /trade2/search/poe2/{league}/{searchId}[/live]
  // or pathofexile2.com/trade/search/poe2/{league}/{searchId}[/live]
  if (
    (segments[0] === "trade2" || segments[0] === "trade") &&
    segments[1] === "search" &&
    segments[2] === "poe2" &&
    segments.length >= 5
  ) {
    const league = segments[3];
    const searchId = segments[4];
    if (!league || !searchId || searchId === "live") return null;
    return { game: GAMES.POE2, league, searchId };
  }

  // PoE 1: /trade/search/{league}/{searchId}[/live]
  if (
    segments[0] === "trade" &&
    segments[1] === "search" &&
    segments.length >= 4
  ) {
    const league = segments[2];
    const searchId = segments[3];
    if (!league || !searchId || searchId === "live") return null;
    return { game: GAMES.POE1, league, searchId };
  }

  return null;
};

export const isValidTradeUrl = rawUrl => parseTradeUrl(rawUrl) !== null;

export const isStatelessSearchId = searchId =>
  typeof searchId === "string" &&
  searchId.length > 24 &&
  searchId.startsWith("H4sI");

export const getSearchUrl = (game, league) => {
  const encodedLeague = encodeURIComponent(decodeURIComponent(league));
  return game === GAMES.POE2
    ? `${BASE_URLS.POE2_SEARCH}/${encodedLeague}`
    : `${BASE_URLS.POE1_SEARCH}/${encodedLeague}`;
};

export const getWebSocketUri = (rawUrl, overrideSearchId = null) => {
  const info = parseTradeUrl(rawUrl);
  if (!info) {
    throw new Error(`Invalid Path of Exile trade URL: ${rawUrl}`);
  }

  const targetId = overrideSearchId || info.searchId;
  if (info.game === GAMES.POE2) {
    return `${BASE_URLS.POE2_WS}/${info.league}/${targetId}`;
  }
  return `${BASE_URLS.POE1_WS}/${info.league}/${targetId}`;
};

export const getFetchUrl = (ids, game, searchId) => {
  const joinedIds = Array.isArray(ids)
    ? ids.map(id => encodeURIComponent(id)).join(",")
    : encodeURIComponent(String(ids || ""));
  const encodedQuery = searchId ? `query=${encodeURIComponent(searchId)}` : "";

  if (game === GAMES.POE2) {
    const params = [encodedQuery, "realm=poe2"].filter(Boolean).join("&");
    return `${BASE_URLS.POE2_FETCH}/${joinedIds}?${params}`;
  }

  return encodedQuery
    ? `${BASE_URLS.POE1_FETCH}/${joinedIds}?${encodedQuery}`
    : `${BASE_URLS.POE1_FETCH}/${joinedIds}`;
};

export const getWhisperUrl = game =>
  game === GAMES.POE2 ? BASE_URLS.POE2_WHISPER : BASE_URLS.POE1_WHISPER;

export const replaceLeagueInUrl = (rawUrl, newLeague) => {
  const info = parseTradeUrl(rawUrl);
  if (!info || typeof newLeague !== "string" || !newLeague.trim()) {
    return rawUrl;
  }

  const encodedLeague = encodeURIComponent(newLeague.trim());
  if (info.game === GAMES.POE2) {
    return `${BASE_URLS.SITE_ORIGIN}/trade2/search/poe2/${encodedLeague}/${info.searchId}`;
  }
  return `${BASE_URLS.SITE_ORIGIN}/trade/search/${encodedLeague}/${info.searchId}`;
};
