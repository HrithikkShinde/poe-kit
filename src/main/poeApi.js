import { BASE_URLS, GAMES, STORE_KEYS } from "../shared/constants.js";
import {
  getFetchUrl,
  getSearchUrl,
  getWhisperUrl,
} from "../shared/tradeUrl.js";
import { TradeRateLimiter } from "../shared/rateLimiter.js";

const DEFAULT_USER_AGENT = "PoE-Live-Search-Manager/2.0.0";

export const createPoeApi = ({
  store,
  fetchImpl = globalThis.fetch,
  onRateLimitChange = () => {},
} = {}) => {
  // Separate limiters for /search vs /fetch (GGG enforces independent rate-limit buckets!)
  const fetchLimiters = {
    [GAMES.POE1]: new TradeRateLimiter({
      minIntervalMs: 350,
      onStatusChange: limited => onRateLimitChange(GAMES.POE1, limited),
    }),
    [GAMES.POE2]: new TradeRateLimiter({
      minIntervalMs: 350,
      onStatusChange: limited => onRateLimitChange(GAMES.POE2, limited),
    }),
  };

  const searchLimiters = {
    [GAMES.POE1]: new TradeRateLimiter({
      minIntervalMs: 350,
      onStatusChange: limited => onRateLimitChange(GAMES.POE1, limited),
    }),
    [GAMES.POE2]: new TradeRateLimiter({
      minIntervalMs: 350,
      onStatusChange: limited => onRateLimitChange(GAMES.POE2, limited),
    }),
  };

  // Dedicated high-priority limiters so Travel-to-Hideout / Direct Whisper
  // never waits behind a burst of /fetch requests.
  const actionLimiters = {
    [GAMES.POE1]: new TradeRateLimiter({ minIntervalMs: 250 }),
    [GAMES.POE2]: new TradeRateLimiter({ minIntervalMs: 250 }),
  };

  const buildCookieHeader = () => {
    const sessionId = (store.get(STORE_KEYS.POE_SESSION_ID, "") || "").trim();
    const cfClearance = (store.get(STORE_KEYS.CF_CLEARANCE, "") || "").trim();
    const parts = [];
    if (sessionId) parts.push(`POESESSID=${sessionId}`);
    if (cfClearance) parts.push(`cf_clearance=${cfClearance}`);
    return parts.join("; ");
  };

  const buildUserAgent = () => {
    const customUa = (store.get(STORE_KEYS.USER_AGENT, "") || "").trim();
    if (customUa) return customUa;
    const contactEmail = (store.get(STORE_KEYS.CONTACT_EMAIL, "") || "").trim();
    return contactEmail
      ? `${DEFAULT_USER_AGENT} (contact: ${contactEmail})`
      : DEFAULT_USER_AGENT;
  };

  const buildWsHeaders = () => {
    const headers = {
      "User-Agent": buildUserAgent(),
      Origin: BASE_URLS.SITE_ORIGIN,
    };
    const cookie = buildCookieHeader();
    if (cookie) {
      headers.Cookie = cookie;
    }
    return headers;
  };

  const buildHeaders = () => {
    const headers = {
      "Content-Type": "application/json",
      "User-Agent": buildUserAgent(),
      Origin: BASE_URLS.SITE_ORIGIN,
      Referer: `${BASE_URLS.SITE_ORIGIN}/`,
      "X-Requested-With": "XMLHttpRequest",
    };
    const cookie = buildCookieHeader();
    if (cookie) {
      headers.Cookie = cookie;
    }
    return headers;
  };

  const handleResponseError = async (response, context) => {
    if (response.status === 401) {
      throw new Error(
        `401 Unauthorized (${context}): POESESSID is missing or expired. Sign in again in the Account tab.`
      );
    }
    if (response.status === 403) {
      throw new Error(
        `403 Forbidden (${context}): Blocked by Cloudflare or expired session. Use "Sign in with Path of Exile" in Account tab to refresh POESESSID & cf_clearance.`
      );
    }
    if (response.status === 429) {
      throw new Error(
        `429 Rate Limited (${context}): GGG rate limit reached. Backing off automatically.`
      );
    }
    const bodyText =
      typeof response.text === "function" ? await response.text() : "";
    throw new Error(
      `HTTP ${response.status} (${context})${bodyText ? `: ${bodyText.slice(0, 140)}` : ""}`
    );
  };

  const fetchItemDetails = (ids, game, searchId) => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    const limiter = fetchLimiters[targetGame];

    return limiter.schedule(async () => {
      const url = getFetchUrl(ids, targetGame, searchId);
      const response = await fetchImpl(url, {
        method: "GET",
        headers: buildHeaders(),
      });

      limiter.updateFromHeaders(response.headers);

      if (!response.ok) {
        await handleResponseError(response, `fetch ${targetGame}`);
      }

      const data = await response.json();
      if (!data || !Array.isArray(data.result)) {
        throw new Error(`Unexpected fetch response for ${targetGame}`);
      }
      return data.result;
    });
  };

  const sendTradeToken = (game, token) => {
    if (!token || typeof token !== "string") {
      return Promise.reject(new Error("Missing trade token"));
    }
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    const limiter = actionLimiters[targetGame];

    return limiter.schedule(async () => {
      const url = getWhisperUrl(targetGame);
      const response = await fetchImpl(url, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify({ token }),
      });

      limiter.updateFromHeaders(response.headers);

      if (!response.ok) {
        await handleResponseError(response, `whisper ${targetGame}`);
      }

      return response.json();
    });
  };

  const fetchLeagues = async game => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    const url =
      targetGame === GAMES.POE2
        ? BASE_URLS.POE2_LEAGUES
        : BASE_URLS.POE1_LEAGUES;

    const response = await fetchImpl(url, {
      method: "GET",
      headers: buildHeaders(),
    });

    if (!response.ok) {
      await handleResponseError(response, `leagues ${targetGame}`);
    }

    const data = await response.json();
    return Array.isArray(data.result) ? data.result : [];
  };

  const resolveSearchId = (game, league, queryObj) => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    const limiter = searchLimiters[targetGame];

    return limiter.schedule(async () => {
      const url = getSearchUrl(targetGame, league);
      const body =
        queryObj && typeof queryObj === "object" && "query" in queryObj
          ? queryObj
          : { query: queryObj, sort: { price: "asc" } };

      const response = await fetchImpl(url, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify(body),
      });

      limiter.updateFromHeaders(response.headers);

      if (!response.ok) {
        await handleResponseError(response, `search ${targetGame}`);
      }

      const data = await response.json();
      if (!data || typeof data.id !== "string" || !data.id) {
        throw new Error(`Search resolution did not return a query ID`);
      }
      return data.id;
    });
  };

  const currencyCache = {};
  const statsCache = {};
  const itemsCache = {};
  const searchResultCache = new Map();

  const fetchItemsData = async game => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    if (itemsCache[targetGame]) {
      return itemsCache[targetGame];
    }

    const url =
      targetGame === GAMES.POE2 ? BASE_URLS.POE2_ITEMS : BASE_URLS.POE1_ITEMS;

    const response = await fetchImpl(url, {
      method: "GET",
      headers: { "User-Agent": buildUserAgent() },
    });

    if (!response.ok) {
      await handleResponseError(response, `items ${targetGame}`);
    }

    const data = await response.json();
    const result = Array.isArray(data?.result) ? data.result : [];
    itemsCache[targetGame] = result;
    return result;
  };

  const fetchStatsData = async game => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    if (statsCache[targetGame]) {
      return statsCache[targetGame];
    }

    const url =
      targetGame === GAMES.POE2 ? BASE_URLS.POE2_STATS : BASE_URLS.POE1_STATS;

    const response = await fetchImpl(url, {
      method: "GET",
      headers: { "User-Agent": buildUserAgent() },
    });

    if (!response.ok) {
      await handleResponseError(response, `stats ${targetGame}`);
    }

    const data = await response.json();
    const result = Array.isArray(data?.result) ? data.result : [];
    statsCache[targetGame] = result;
    return result;
  };

  const searchAndFetchComparables = async (
    game,
    league,
    queryBody,
    { maxItems = 10 } = {}
  ) => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    const cacheKey = `${targetGame}:${league}:${JSON.stringify(queryBody)}`;
    const cached = searchResultCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 60000) {
      return cached.value;
    }

    const limiter = searchLimiters[targetGame];
    const searchData = await limiter.schedule(async () => {
      const url = getSearchUrl(targetGame, league);
      const response = await fetchImpl(url, {
        method: "POST",
        headers: buildHeaders(),
        body: JSON.stringify(queryBody),
      });
      limiter.updateFromHeaders(response.headers);
      if (!response.ok) {
        await handleResponseError(response, `price-check search ${targetGame}`);
      }
      return response.json();
    });

    const queryId = searchData?.id || "";
    const resultIds = Array.isArray(searchData?.result)
      ? searchData.result.slice(0, Math.min(10, maxItems))
      : [];

    if (resultIds.length === 0) {
      const emptyVal = { queryId, total: searchData?.total || 0, items: [] };
      searchResultCache.set(cacheKey, { ts: Date.now(), value: emptyVal });
      return emptyVal;
    }

    const items = await fetchItemDetails(resultIds, targetGame, queryId);
    const val = { queryId, total: searchData?.total || items.length, items };
    searchResultCache.set(cacheKey, { ts: Date.now(), value: val });
    return val;
  };

  const fetchCurrencyMap = async game => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    if (currencyCache[targetGame]) {
      return currencyCache[targetGame];
    }

    const url =
      targetGame === GAMES.POE2 ? BASE_URLS.POE2_STATIC : BASE_URLS.POE1_STATIC;

    const response = await fetchImpl(url, {
      method: "GET",
      headers: { "User-Agent": buildUserAgent() },
    });

    if (!response.ok) {
      await handleResponseError(response, `static ${targetGame}`);
    }

    const data = await response.json();
    const map = {};
    for (const group of Array.isArray(data?.result) ? data.result : []) {
      for (const entry of Array.isArray(group?.entries) ? group.entries : []) {
        if (entry?.id && entry?.image) {
          map[entry.id] = {
            text: entry.text || entry.id,
            image: entry.image.startsWith("http")
              ? entry.image
              : `${BASE_URLS.CDN_ORIGIN}${entry.image}`,
          };
        }
      }
    }

    currencyCache[targetGame] = map;
    return map;
  };

  return {
    buildHeaders,
    buildWsHeaders,
    fetchItemDetails,
    resolveSearchId,
    sendTradeToken,
    fetchLeagues,
    fetchCurrencyMap,
    fetchStatsData,
    fetchItemsData,
    searchAndFetchComparables,
    isRateLimited: game =>
      Boolean(
        fetchLimiters[game]?.isRateLimited() ||
          searchLimiters[game]?.isRateLimited()
      ),
  };
};
