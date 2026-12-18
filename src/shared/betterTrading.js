import { BASE_URLS, GAMES } from "./constants.js";
import { parseTradeUrl } from "./tradeUrl.js";

const decodeBase64Utf8 = str => {
  const normalized = str.trim().replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  if (typeof Buffer !== "undefined") {
    return Buffer.from(padded, "base64").toString("utf8");
  }
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, c => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
};

const encodeBase64Utf8 = str => {
  if (typeof Buffer !== "undefined") {
    return Buffer.from(str, "utf8").toString("base64");
  }
  const bytes = new TextEncoder().encode(str);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
};

const normalizeLocationToUrl = (rawLocation, fallbackGame, fallbackLeague) => {
  if (!rawLocation || typeof rawLocation !== "string") return null;
  const loc = rawLocation.trim();

  // Already a full URL
  if (/^https?:\/\//i.test(loc)) {
    const parsed = parseTradeUrl(loc);
    return parsed ? { searchUrl: loc, game: parsed.game } : null;
  }

  // Better Trading format: "trade2:search/poe2/{league}/{slug}" or "search/{league}/{slug}" or "{type}:{slug}"
  const cleaned = loc
    .replace(/^trade2:/i, "/trade2/")
    .replace(/^trade:/i, "/trade/")
    .replace(/^\/+/, "");

  if (cleaned.startsWith("trade2/") || cleaned.startsWith("trade/")) {
    const fullUrl = `${BASE_URLS.SITE_ORIGIN}/${cleaned}`;
    const parsed = parseTradeUrl(fullUrl);
    if (parsed) return { searchUrl: fullUrl, game: parsed.game };
  }

  if (cleaned.startsWith("search/poe2/")) {
    const fullUrl = `${BASE_URLS.SITE_ORIGIN}/trade2/${cleaned}`;
    const parsed = parseTradeUrl(fullUrl);
    if (parsed) return { searchUrl: fullUrl, game: parsed.game };
  }

  if (cleaned.startsWith("search/")) {
    const prefix = fallbackGame === GAMES.POE2 ? "trade2/search/poe2" : "trade/search";
    const rest = cleaned.replace(/^search\/(?:poe2\/)?/, "");
    const fullUrl = `${BASE_URLS.SITE_ORIGIN}/${prefix}/${rest}`;
    const parsed = parseTradeUrl(fullUrl);
    if (parsed) return { searchUrl: fullUrl, game: parsed.game };
  }

  // Bare slug fallback (e.g. "NK6Ec5" or "search:NK6Ec5")
  const slug = cleaned.includes(":") ? cleaned.split(":").pop() : cleaned;
  if (slug && fallbackLeague) {
    const encodedLeague = encodeURIComponent(fallbackLeague);
    const fullUrl =
      fallbackGame === GAMES.POE2
        ? `${BASE_URLS.SITE_ORIGIN}/trade2/search/poe2/${encodedLeague}/${slug}`
        : `${BASE_URLS.SITE_ORIGIN}/trade/search/${encodedLeague}/${slug}`;
    const parsed = parseTradeUrl(fullUrl);
    if (parsed) return { searchUrl: fullUrl, game: parsed.game };
  }

  return null;
};

const detectFolderGame = (rawFolder, defaultGame) => {
  const gv = String(rawFolder?.gameVersion ?? rawFolder?.game ?? "").toLowerCase();
  if (gv === "2" || gv === "poe2") return GAMES.POE2;
  if (gv === "1" || gv === "poe1") return GAMES.POE1;
  return defaultGame === GAMES.POE1 ? GAMES.POE1 : GAMES.POE2;
};

const normalizeRawFolder = (rawFolder, defaultGame, defaultLeague) => {
  if (!rawFolder || typeof rawFolder !== "object") return null;

  const title = String(rawFolder.title || rawFolder.tit || "Imported Folder").trim();
  const folderGame = detectFolderGame(rawFolder, defaultGame);
  const rawTrades =
    rawFolder.trades || rawFolder.trs || rawFolder.bookmarks || [];

  if (!Array.isArray(rawTrades)) return null;

  const bookmarks = [];
  for (const t of rawTrades) {
    if (!t || typeof t !== "object") continue;
    const rawLoc = t.location || t.loc || t.searchUrl || t.url || t.slug;
    const resolved = normalizeLocationToUrl(rawLoc, folderGame, defaultLeague);
    if (!resolved) continue;
    bookmarks.push({
      title: String(t.title || t.tit || t.name || "Saved Search").trim(),
      searchUrl: resolved.searchUrl,
      game: resolved.game,
    });
  }

  const inferredGame = bookmarks[0]?.game || folderGame;
  return {
    title,
    game: inferredGame,
    bookmarks,
  };
};

/**
 * Parses a Better Path of Exile Trading export string (1:/2:/3:/4: Base64 JSON)
 * OR a full JSON backup file into normalized folder objects.
 */
export const parseBetterTradingImport = (
  rawInput,
  { defaultGame = GAMES.POE2, defaultLeague = "Standard" } = {}
) => {
  if (typeof rawInput !== "string" || !rawInput.trim()) {
    throw new Error("Unrecognized Better Trading input: empty text.");
  }

  let text = rawInput.trim();
  let parsed = null;

  // Strip version prefix like "3:" or "4:"
  const versionMatch = text.match(/^(\d+):([\s\S]+)$/);
  if (versionMatch) {
    const body = versionMatch[2].trim();
    try {
      parsed = JSON.parse(body);
    } catch {
      try {
        parsed = JSON.parse(decodeBase64Utf8(body));
      } catch {
        try {
          parsed = JSON.parse(decodeURIComponent(body));
        } catch {
          parsed = null;
        }
      }
    }
  } else {
    try {
      parsed = JSON.parse(text);
    } catch {
      try {
        parsed = JSON.parse(decodeBase64Utf8(text));
      } catch {
        parsed = null;
      }
    }
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error(
      "Unrecognized Better Trading format. Paste a folder export string (e.g. 3:eyJ...) or a valid JSON backup."
    );
  }

  const rawFolders = Array.isArray(parsed)
    ? parsed
    : Array.isArray(parsed.folders)
      ? parsed.folders
      : Array.isArray(parsed.bookmarkFolders)
        ? parsed.bookmarkFolders
        : [parsed];

  const folders = rawFolders
    .map(f => normalizeRawFolder(f, defaultGame, defaultLeague))
    .filter(f => f && f.bookmarks.length > 0);

  if (folders.length === 0) {
    throw new Error("No valid PoE 1 or PoE 2 trade bookmarks found in import.");
  }

  return folders;
};

export const exportFolderToBetterTradingString = folder => {
  const payload = {
    tit: folder?.title || "Exile Live Folder",
    gameVersion: folder?.game === GAMES.POE1 ? "1" : "2",
    trs: (folder?.bookmarks || []).map(b => ({
      tit: b.title || b.name || "Saved Search",
      loc: b.searchUrl,
    })),
  };
  return `3:${encodeBase64Utf8(JSON.stringify(payload))}`;
};
