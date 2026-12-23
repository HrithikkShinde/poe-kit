import crypto from "crypto";
import { GAMES, MAX_LIVE_SEARCHES, STORE_KEYS } from "../shared/constants.js";
import {
  getWebSocketUri,
  isStatelessSearchId,
  parseTradeUrl,
  replaceLeagueInUrl,
} from "../shared/tradeUrl.js";
import { chunkIds, parseListingItem } from "../shared/itemParser.js";
import { decodeStatelessQuery } from "./statelessQuery.js";

const FATAL_HTTP_CODES = new Set([401, 403, 404, 429]);
const MAX_BACKOFF_MS = 60000;
const MAX_DIAGNOSTIC_LOGS = 100;
const DEDUPE_WINDOW_MS = 5 * 60 * 1000;

const parseErrorStatusCode = error => {
  const message = String(error?.message || "");
  const match = message.match(/\b(\d{3})\b/);
  return match ? Number(match[1]) : null;
};

const formatTimestamp = (date = new Date()) => {
  const pad = n => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(
    date.getDate()
  )} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(
    date.getSeconds()
  )}`;
};

const decodeCloseReason = reason => {
  if (!reason) return "";
  if (typeof reason === "string") return reason;
  if (Buffer.isBuffer(reason)) return reason.toString("utf8");
  return String(reason);
};

export const createWsManager = ({
  store,
  poeApi,
  WebSocketCtor,
  connectDelayMs = 2300,
  reconnectDelayMs = 3000,
  onSocketState = () => {},
  onResultsUpdate = () => {},
  onNewListing = () => {},
  onDiagnosticLog = () => {},
  onError = () => {},
  onNotify = () => {},
  onCopy = () => {},
} = {}) => {
  const entries = new Map();
  const diagnosticLogs = [];
  const recentHashes = new Map();
  let connectQueue = Promise.resolve();
  let notificationQueue = Promise.resolve();

  const isDuplicateHash = hash => {
    if (!hash) return false;
    const now = Date.now();
    const prev = recentHashes.get(hash);
    if (prev && now - prev < DEDUPE_WINDOW_MS) {
      return true;
    }
    recentHashes.set(hash, now);
    if (recentHashes.size > 500) {
      for (const [k, ts] of recentHashes.entries()) {
        if (now - ts >= DEDUPE_WINDOW_MS) recentHashes.delete(k);
      }
    }
    return false;
  };

  const recordLog = (level, searchName, message) => {
    const logEntry = {
      id: crypto.randomUUID(),
      timestamp: formatTimestamp(),
      level,
      searchName,
      message,
    };
    diagnosticLogs.unshift(logEntry);
    if (diagnosticLogs.length > MAX_DIAGNOSTIC_LOGS) {
      diagnosticLogs.length = MAX_DIAGNOSTIC_LOGS;
    }
    onDiagnosticLog(logEntry);
  };

  const getDiagnosticLogs = () => [...diagnosticLogs];

  const clearDiagnosticLogs = () => {
    diagnosticLogs.length = 0;
  };

  const persistConnections = () => {
    const serialized = Array.from(entries.values()).map(entry => ({
      id: entry.id,
      name: entry.name,
      searchUrl: entry.searchUrl,
      game: entry.game,
      league: entry.league,
      paused: Boolean(entry.paused),
      soundStyle: entry.soundStyle || "default",
    }));
    store.set(STORE_KEYS.WS_CONNECTIONS, serialized);
  };

  const toPublicSocket = entry => {
    const isConnected = Boolean(
      entry.socket && entry.socket.readyState === WebSocketCtor.OPEN
    );
    return {
      id: entry.id,
      name: entry.name,
      searchUrl: entry.searchUrl,
      game: entry.game,
      league: entry.league,
      paused: Boolean(entry.paused),
      soundStyle: entry.soundStyle || "default",
      hitCount: entry.hitCount || 0,
      isConnected,
      status: entry.status || (isConnected ? "live" : "off"),
      retryCount: entry.retryCount || 0,
      nextRetryInMs: entry.nextRetryInMs || 0,
      lastCloseCode: entry.lastCloseCode ?? null,
      lastCloseReason: entry.lastCloseReason || "",
      lastError: entry.lastError || null,
    };
  };

  const getPublicSockets = () =>
    Array.from(entries.values()).map(toPublicSocket);

  const emitState = entry => {
    onSocketState(toPublicSocket(entry));
  };

  const clearTimers = entry => {
    if (entry.pingTimeout) {
      clearTimeout(entry.pingTimeout);
      entry.pingTimeout = null;
    }
    if (entry.reconnectTimeout) {
      clearTimeout(entry.reconnectTimeout);
      entry.reconnectTimeout = null;
    }
  };

  const enqueueOsNotification = (title, body, whisperMessage) => {
    const intervalMs = store.get(STORE_KEYS.NOTIFICATION_INTERVAL_MS, 5000);
    notificationQueue = notificationQueue.then(async () => {
      if (whisperMessage && store.get(STORE_KEYS.COPY_WHISPER, true)) {
        onCopy(whisperMessage);
      }
      onNotify({ title, body });
      if (intervalMs > 0) {
        await new Promise(resolve => setTimeout(resolve, intervalMs));
      }
    });
  };

  const appendResults = newItems => {
    const current = store.get(STORE_KEYS.RESULTS, []);
    const limit = Number(store.get(STORE_KEYS.RESULTS_LIMIT, 100)) || 100;
    const updated = [...newItems, ...current].slice(0, limit);
    store.set(STORE_KEYS.RESULTS, updated);
    onResultsUpdate(updated);
  };

  const handleIncomingIds = async (entry, itemIds) => {
    const hasLongJwt = itemIds.some(id => typeof id === "string" && id.length > 100);
    const batches = chunkIds(itemIds, hasLongJwt ? 1 : undefined);
    const timestamp = formatTimestamp();

    for (const batch of batches) {
      try {
        const activeSearchId = entry.resolvedSearchId || entry.searchId;
        const rawItems = await poeApi.fetchItemDetails(
          batch,
          entry.game,
          activeSearchId
        );
        const ignoredList = store.get(STORE_KEYS.IGNORED_SELLERS, []);
        const ignoredSet = new Set(
          Array.isArray(ignoredList)
            ? ignoredList.map(s => String(s).trim().toLowerCase())
            : []
        );

        const parsedResults = rawItems
          .map(raw => {
            const item = parseListingItem(raw);
            return {
              id: crypto.randomUUID(),
              timestamp,
              createdAt: Date.now(),
              searchName: entry.name,
              searchUrl: entry.searchUrl,
              searchSoundStyle: entry.soundStyle || "default",
              game: entry.game,
              ...item,
            };
          })
          .filter(res => {
            if (isDuplicateHash(res.itemHash)) return false;
            if (res.seller && ignoredSet.has(res.seller.trim().toLowerCase())) {
              return false;
            }
            return true;
          });

        if (parsedResults.length === 0) continue;

        entry.hitCount = (entry.hitCount || 0) + parsedResults.length;
        emitState(entry);

        recordLog(
          "info",
          entry.name,
          `Fetched ${parsedResults.length} new listing(s)`
        );
        appendResults(parsedResults);

        const windowsNotifEnabled = store.get(
          STORE_KEYS.WINDOWS_NOTIFICATIONS,
          false
        );
        const copyEnabled = store.get(STORE_KEYS.COPY_WHISPER, true);

        for (const res of parsedResults) {
          onNewListing(res);

          const notifTitle = `[${res.game.toUpperCase()}] ${res.searchName}`;
          const notifBody = [
            res.itemTitle,
            res.price,
            res.isAsyncTrade ? "(Async / Hideout)" : "",
          ]
            .filter(Boolean)
            .join(" — ");

          if (windowsNotifEnabled) {
            enqueueOsNotification(notifTitle, notifBody, res.whisperMessage);
          } else if (copyEnabled && res.whisperMessage) {
            onCopy(res.whisperMessage);
          }
        }
      } catch (err) {
        const msg = err.message || String(err);
        recordLog("error", entry.name, `Fetch failed: ${msg}`);
        onError(msg);
      }
    }
  };

  const connectImmediate = async id => {
    const entry = entries.get(id);
    if (!entry || entry.paused) return;

    const sessionId = (store.get(STORE_KEYS.POE_SESSION_ID, "") || "").trim();
    if (!sessionId) {
      entry.status = "error";
      entry.lastError = "Missing POESESSID. Sign in via Account tab.";
      emitState(entry);
      return;
    }

    if (
      entry.socket &&
      (entry.socket.readyState === WebSocketCtor.OPEN ||
        entry.socket.readyState === WebSocketCtor.CONNECTING)
    ) {
      return;
    }

    entry.manualDisconnect = false;
    entry.status = "connecting";
    entry.lastError = null;
    entry.lastErrorCode = null;
    entry.nextRetryInMs = 0;
    emitState(entry);

    if (isStatelessSearchId(entry.searchId) && !entry.resolvedSearchId) {
      const decodedQuery = decodeStatelessQuery(entry.searchId);
      if (!decodedQuery) {
        const msg = "Failed to decode compressed H4sI search query.";
        entry.status = "error";
        entry.lastError = msg;
        recordLog("error", entry.name, msg);
        emitState(entry);
        onError(msg);
        return;
      }

      try {
        recordLog("info", entry.name, "Resolving compressed H4sI query via GGG search API...");
        entry.resolvedSearchId = await poeApi.resolveSearchId(
          entry.game,
          entry.league,
          decodedQuery
        );
        recordLog(
          "info",
          entry.name,
          `Resolved query -> ID ${entry.resolvedSearchId}`
        );
      } catch (err) {
        const msg = err.message || String(err);
        entry.status = "error";
        entry.lastError = msg;
        recordLog("error", entry.name, `Query resolve failed: ${msg}`);
        emitState(entry);
        onError(`[${entry.name}] ${msg}`);
        return;
      }
    }

    if (entry.paused || !entries.has(entry.id)) return;

    let wsUri;
    try {
      wsUri = getWebSocketUri(entry.searchUrl, entry.resolvedSearchId);
    } catch (err) {
      entry.status = "error";
      entry.lastError = err.message;
      recordLog("error", entry.name, err.message);
      emitState(entry);
      onError(err.message);
      return;
    }

    recordLog("info", entry.name, `Connecting to ${wsUri}`);

    const wsHeaders =
      typeof poeApi.buildWsHeaders === "function"
        ? poeApi.buildWsHeaders()
        : poeApi.buildHeaders();
    const socket = new WebSocketCtor(wsUri, {
      headers: wsHeaders,
    });
    entry.socket = socket;

    socket.on("open", () => {
      entry.status = "live";
      entry.retryCount = 0;
      entry.nextRetryInMs = 0;
      entry.lastError = null;
      entry.lastErrorCode = null;
      entry.lastCloseCode = null;
      entry.lastCloseReason = "";
      recordLog("success", entry.name, "Connected (Live)");
      emitState(entry);
    });

    socket.on("message", raw => {
      try {
        const text = typeof raw === "string" ? raw : raw.toString("utf8");
        const parsed = JSON.parse(text);
        const incomingIds = Array.isArray(parsed?.new)
          ? parsed.new
          : Array.isArray(parsed?.result)
            ? parsed.result
            : typeof parsed?.result === "string" && parsed.result
              ? [parsed.result]
              : null;

        if (incomingIds && incomingIds.length > 0) {
          recordLog(
            "info",
            entry.name,
            `WS hit: ${incomingIds.length} new item(s)`
          );
          handleIncomingIds(entry, incomingIds);
        } else {
          recordLog("info", entry.name, `WS msg: ${text.slice(0, 140)}`);
        }
      } catch (err) {
        recordLog("error", entry.name, `Malformed WS message: ${err.message}`);
        onError(`Malformed WebSocket message: ${err.message}`);
      }
    });

    socket.on("error", err => {
      const code = parseErrorStatusCode(err);
      entry.lastErrorCode = code;
      if (code === 401) {
        entry.lastError = "401 Unauthorized — check POESESSID";
      } else if (code === 403) {
        entry.lastError = "403 Forbidden — refresh Chrome session / Cloudflare";
      } else if (code === 404) {
        entry.lastError = "404 Search not found — check league or search ID";
      } else if (code === 429) {
        entry.lastError = "429 Rate limit exceeded";
      } else {
        entry.lastError = err.message || "WebSocket connection error";
      }
      entry.status = "error";
      recordLog("error", entry.name, entry.lastError);
      onError(`[${entry.name}] ${entry.lastError}`);
      emitState(entry);
    });

    socket.on("close", (code, reason) => {
      clearTimers(entry);
      if (entry.socket === socket) {
        entry.socket = null;
      }

      const reasonText = decodeCloseReason(reason);
      if (typeof code === "number") {
        entry.lastCloseCode = code;
      }
      if (reasonText) {
        entry.lastCloseReason = reasonText;
      }

      if (entry.manualDisconnect) {
        entry.status = entry.paused ? "paused" : "off";
        entry.nextRetryInMs = 0;
        emitState(entry);
        return;
      }

      if (entry.lastErrorCode && FATAL_HTTP_CODES.has(entry.lastErrorCode)) {
        entry.status = "error";
        entry.nextRetryInMs = 0;
        recordLog(
          "error",
          entry.name,
          `Stopped retrying (HTTP ${entry.lastErrorCode})`
        );
        emitState(entry);
        return;
      }

      if (!entries.has(entry.id) || entry.paused) {
        emitState(entry);
        return;
      }

      entry.retryCount = (entry.retryCount || 0) + 1;
      const delayMs = Math.min(
        MAX_BACKOFF_MS,
        reconnectDelayMs * Math.pow(2, entry.retryCount - 1)
      );
      entry.status = "retrying";
      entry.nextRetryInMs = delayMs;

      const closeDetail = [
        typeof code === "number" ? `code ${code}` : "closed",
        reasonText ? `"${reasonText}"` : "",
      ]
        .filter(Boolean)
        .join(" ");

      recordLog(
        "warn",
        entry.name,
        `Disconnected (${closeDetail}) — retrying #${entry.retryCount} in ${Math.round(
          delayMs / 1000
        )}s`
      );
      emitState(entry);

      entry.reconnectTimeout = setTimeout(() => {
        connect(entry.id);
      }, delayMs);
    });
  };

  const connect = id => {
    connectQueue = connectQueue.then(async () => {
      await connectImmediate(id);
      if (connectDelayMs > 0) {
        await new Promise(resolve => setTimeout(resolve, connectDelayMs));
      }
    });
    return connectQueue;
  };

  const disconnect = id => {
    const entry = entries.get(id);
    if (!entry) return;
    entry.manualDisconnect = true;
    entry.nextRetryInMs = 0;
    clearTimers(entry);
    if (
      entry.socket &&
      (entry.socket.readyState === WebSocketCtor.OPEN ||
        entry.socket.readyState === WebSocketCtor.CONNECTING)
    ) {
      entry.socket.close();
    }
    entry.status = entry.paused ? "paused" : "off";
    emitState(entry);
  };

  const togglePause = id => {
    const entry = entries.get(id);
    if (!entry) return getPublicSockets();

    entry.paused = !entry.paused;
    if (entry.paused) {
      entry.retryCount = 0;
      disconnect(id);
      recordLog("info", entry.name, "Paused");
    } else {
      entry.retryCount = 0;
      entry.status = "connecting";
      recordLog("info", entry.name, "Resumed");
      connect(id);
    }
    persistConnections();
    emitState(entry);
    return getPublicSockets();
  };

  const addSearch = ({ name, searchUrl, id }, { autoConnect = true } = {}) => {
    if (entries.size >= MAX_LIVE_SEARCHES) {
      throw new Error(
        `Maximum of ${MAX_LIVE_SEARCHES} live searches reached (GGG limit).`
      );
    }

    const parsed = parseTradeUrl(searchUrl);
    if (!parsed) {
      throw new Error(`Invalid Path of Exile 1/2 trade URL: ${searchUrl}`);
    }

    const shouldPause = !autoConnect;
    const entryId = id || crypto.randomUUID();
    const entry = {
      id: entryId,
      name: String(name || parsed.searchId).trim(),
      searchUrl: searchUrl.trim(),
      game: parsed.game,
      league: decodeURIComponent(parsed.league),
      searchId: parsed.searchId,
      paused: shouldPause,
      status: shouldPause ? "paused" : "off",
      retryCount: 0,
      nextRetryInMs: 0,
      lastCloseCode: null,
      lastCloseReason: "",
      socket: null,
      lastError: null,
      lastErrorCode: null,
      manualDisconnect: false,
      pingTimeout: null,
      reconnectTimeout: null,
    };

    entries.set(entryId, entry);
    persistConnections();
    if (autoConnect) {
      connect(entryId);
    }
    return getPublicSockets();
  };

  const removeSearch = id => {
    disconnect(id);
    entries.delete(id);
    persistConnections();
    return getPublicSockets();
  };

  const removeAll = () => {
    for (const id of Array.from(entries.keys())) {
      disconnect(id);
      entries.delete(id);
    }
    persistConnections();
    return [];
  };

  const setGamePaused = (game, paused) => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    const nextPaused = Boolean(paused);
    for (const entry of entries.values()) {
      if (entry.game !== targetGame) continue;
      entry.paused = nextPaused;
      entry.retryCount = 0;
      if (nextPaused) {
        disconnect(entry.id);
      } else {
        entry.status = "connecting";
        connect(entry.id);
      }
      emitState(entry);
    }
    recordLog(
      "info",
      targetGame.toUpperCase(),
      nextPaused ? "Paused all searches" : "Resumed all searches"
    );
    persistConnections();
    return getPublicSockets();
  };

  const setSearchSoundStyle = (id, soundStyle) => {
    const entry = entries.get(id);
    if (!entry) return getPublicSockets();
    const allowed = new Set(["default", "marimba", "drop", "bell", "silent"]);
    entry.soundStyle = allowed.has(soundStyle) ? soundStyle : "default";
    persistConnections();
    emitState(entry);
    return getPublicSockets();
  };

  const renameSearch = (id, newName) => {
    const entry = entries.get(id);
    const trimmed = String(newName || "").trim();
    if (!entry || !trimmed) return getPublicSockets();
    entry.name = trimmed;
    persistConnections();
    emitState(entry);
    return getPublicSockets();
  };

  const reconnect = id => {
    const entry = entries.get(id);
    if (entry) {
      entry.paused = false;
      entry.retryCount = 0;
      entry.resolvedSearchId = null;
    }
    disconnect(id);
    return connect(id);
  };

  const reconnectAll = () => {
    for (const entry of entries.values()) {
      if (!entry.paused) {
        entry.retryCount = 0;
        entry.resolvedSearchId = null;
        disconnect(entry.id);
      }
    }
    for (const entry of entries.values()) {
      if (!entry.paused) {
        connect(entry.id);
      }
    }
  };

  const updateLeagueForGame = (game, newLeague) => {
    const targetGame = game === GAMES.POE2 ? GAMES.POE2 : GAMES.POE1;
    for (const entry of entries.values()) {
      if (entry.game === targetGame) {
        disconnect(entry.id);
        entry.searchUrl = replaceLeagueInUrl(entry.searchUrl, newLeague);
        entry.league = newLeague.trim();
        entry.resolvedSearchId = null;
        entry.retryCount = 0;
        if (!entry.paused) {
          connect(entry.id);
        }
      }
    }
    persistConnections();
    return getPublicSockets();
  };

  const loadFromStore = () => {
    const saved = store.get(STORE_KEYS.WS_CONNECTIONS, []);
    if (!Array.isArray(saved)) return;

    for (const item of saved) {
      const parsed = parseTradeUrl(item?.searchUrl);
      if (!parsed) continue;
      const entryId = item.id || crypto.randomUUID();
      entries.set(entryId, {
        id: entryId,
        name: String(item.name || parsed.searchId),
        searchUrl: item.searchUrl.trim(),
        game: parsed.game,
        league: decodeURIComponent(parsed.league),
        searchId: parsed.searchId,
        // Never auto-connect on startup; user selects which searches to start
        paused: true,
        soundStyle: item.soundStyle || "default",
        status: "paused",
        retryCount: 0,
        nextRetryInMs: 0,
        lastCloseCode: null,
        lastCloseReason: "",
        socket: null,
        lastError: null,
        lastErrorCode: null,
        manualDisconnect: false,
        pingTimeout: null,
        reconnectTimeout: null,
      });
    }
  };

  return {
    loadFromStore,
    getPublicSockets,
    getDiagnosticLogs,
    clearDiagnosticLogs,
    connect,
    disconnect,
    togglePause,
    setGamePaused,
    setSearchSoundStyle,
    renameSearch,
    addSearch,
    removeSearch,
    removeAll,
    reconnect,
    reconnectAll,
    updateLeagueForGame,
  };
};
