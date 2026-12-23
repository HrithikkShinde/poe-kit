import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  Notification,
  session,
  shell,
  Tray,
} from "electron";
import fs from "fs";
import path from "path";
import WebSocket from "ws";
import { BASE_URLS, IPC_CHANNELS, STORE_KEYS } from "../shared/constants.js";
import { exportSearchesYaml, parseSearchesYaml } from "../shared/yamlImport.js";
import { ConfigStore } from "./configStore.js";
import { createPoeApi } from "./poeApi.js";
import { createWsManager } from "./wsManager.js";
import { openPoeLoginWindow } from "./authWindow.js";
import { createLocalBridge } from "./localBridge.js";
import { loadPortableData, savePortableData } from "./dataSync.js";
import { createCurrencyRateService } from "./currencyRates.js";
import { detectRunningPoeGame } from "./gameDetector.js";
import { createWin32Bridge, resolveWin32HelperPath } from "./win32Bridge.js";
import { createOverlayController } from "./overlayWindow.js";
import { createAlertPopupController } from "./alertPopupWindow.js";
import { createTrayIconPngBuffer } from "./trayIcon.js";
import { createUpdateService } from "./autoUpdater.js";
import {
  itemFromLiveListing,
  lookupCurrencyRateKey,
  parseClipboardItemText,
} from "../shared/itemTextParser.js";
import {
  buildStatIndex,
  buildTradeSearchQuery,
  matchItemModsToStats,
} from "../shared/statMatcher.js";
import {
  buildBaseTypeIndex,
  resolveCanonicalBaseType,
} from "../shared/baseTypeResolver.js";
import { parseListingItem } from "../shared/itemParser.js";
import {
  formatBasePrice,
  normalizePriceToBase,
  predictMarketPrice,
} from "../shared/pricePredictor.js";
import { parseTradeUrl } from "../shared/tradeUrl.js";
import {
  DEFAULT_CHAT_HOTKEYS,
  sanitizeChatHotkeys,
} from "../shared/chatHotkeys.js";
import crypto from "crypto";

const DEFAULT_DRIVE_SYNC_DIR = "G:\\My Drive\\POE Tool Kit\\POE live search";

// G-Sync / FreeSync Safe Mode: check disableGpu before app.whenReady()
try {
  const earlyConfigPath = path.join(app.getPath("userData"), "config.json");
  if (fs.existsSync(earlyConfigPath)) {
    const earlyCfg = JSON.parse(fs.readFileSync(earlyConfigPath, "utf8"));
    if (earlyCfg?.disableGpu) {
      app.disableHardwareAcceleration();
    }
  }
} catch {
  // Ignore early config parse error
}

app.setAppUserModelId("com.poekit.app");

let mainWindow = null;
let store = null;
let poeApi = null;
let wsManager = null;
let localBridge = null;
let win32Bridge = null;
let overlayController = null;
let alertPopupController = null;
let tray = null;
let trayIconImage = null;
let isQuitting = false;
let updateService = null;
let syncGameHotkeys = null;
const registeredChatKeys = new Set();
const currencyRateService = createCurrencyRateService();
const statIndexCache = {};

const MAX_USED_SNIPE_IDS = 100;
const usedSnipeIds = new Set();

/**
 * Pick the first listing whose hideout token is fresh and not already sniped.
 * Skips items already in usedSnipeIds and items past hideoutTokenExpiresAt.
 * Exported for unit tests.
 */
export const findSnipeCandidate = (results, used = usedSnipeIds, now = Date.now()) => {
  const list = Array.isArray(results) ? results : [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const token = item.hideoutToken || item.whisperToken;
    if (!token) continue;
    if (used.has(token)) continue;
    if (item.hideoutTokenExpiresAt && now >= item.hideoutTokenExpiresAt) continue;
    return item;
  }
  return null;
};
const baseTypeIndexCache = {};

const sendToRenderer = (channel, payload) => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
};

const getSettingsSnapshot = () => ({
  copyWhisper: store.get(STORE_KEYS.COPY_WHISPER, true),
  inAppNotifications: store.get(STORE_KEYS.IN_APP_NOTIFICATIONS, true),
  soundEnabled: store.get(STORE_KEYS.SOUND_ENABLED, true),
  soundVolume: store.get(STORE_KEYS.SOUND_VOLUME, 50),
  soundStyle: store.get(STORE_KEYS.SOUND_STYLE, "marimba"),
  alwaysOnTop: store.get(STORE_KEYS.ALWAYS_ON_TOP, false),
  activeGame: store.get(STORE_KEYS.ACTIVE_GAME, "poe2"),
  windowsNotifications: store.get(STORE_KEYS.WINDOWS_NOTIFICATIONS, false),
  resultsLimit: store.get(STORE_KEYS.RESULTS_LIMIT, 100),
  notificationIntervalMs: store.get(STORE_KEYS.NOTIFICATION_INTERVAL_MS, 5000),
  contactEmail: store.get(STORE_KEYS.CONTACT_EMAIL, ""),
  dataSyncDir: store.get(STORE_KEYS.DATA_SYNC_DIR, ""),
  disableGpu: store.get(STORE_KEYS.DISABLE_GPU, false),
  gameDetectMode: store.get(STORE_KEYS.GAME_DETECT_MODE, "auto"),
  chatHotkeys: sanitizeChatHotkeys(
    store.get(STORE_KEYS.CHAT_HOTKEYS, DEFAULT_CHAT_HOTKEYS)
  ),
});

const syncPortableDataToFolder = () => {
  const syncDir = (store.get(STORE_KEYS.DATA_SYNC_DIR, "") || "").trim();
  if (!syncDir) return null;
  try {
    return savePortableData(syncDir, {
      wsConnections: store.get(STORE_KEYS.WS_CONNECTIONS, []),
      bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
      ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
      settings: getSettingsSnapshot(),
    });
  } catch {
    return null;
  }
};

const applyPortableData = loaded => {
  if (!loaded) return;
  if (Array.isArray(loaded.bookmarkFolders)) {
    store.set(STORE_KEYS.BOOKMARK_FOLDERS, loaded.bookmarkFolders);
  }
  if (Array.isArray(loaded.ignoredSellers)) {
    store.set(STORE_KEYS.IGNORED_SELLERS, loaded.ignoredSellers);
  }
  if (loaded.settings && typeof loaded.settings === "object") {
    const s = loaded.settings;
    if ("soundStyle" in s) store.set(STORE_KEYS.SOUND_STYLE, s.soundStyle);
    if ("soundVolume" in s) store.set(STORE_KEYS.SOUND_VOLUME, s.soundVolume);
    if ("soundEnabled" in s) store.set(STORE_KEYS.SOUND_ENABLED, Boolean(s.soundEnabled));
    if ("inAppNotifications" in s) store.set(STORE_KEYS.IN_APP_NOTIFICATIONS, Boolean(s.inAppNotifications));
    if ("windowsNotifications" in s) store.set(STORE_KEYS.WINDOWS_NOTIFICATIONS, Boolean(s.windowsNotifications));
    if ("copyWhisper" in s) store.set(STORE_KEYS.COPY_WHISPER, Boolean(s.copyWhisper));
    if ("resultsLimit" in s) store.set(STORE_KEYS.RESULTS_LIMIT, Number(s.resultsLimit) || 100);
    if ("activeGame" in s && (s.activeGame === "poe1" || s.activeGame === "poe2")) {
      store.set(STORE_KEYS.ACTIVE_GAME, s.activeGame);
    }
    if ("chatHotkeys" in s) {
      store.set(STORE_KEYS.CHAT_HOTKEYS, sanitizeChatHotkeys(s.chatHotkeys));
    }
  }
  if (Array.isArray(loaded.wsConnections)) {
    wsManager.removeAll();
    for (const conn of loaded.wsConnections) {
      try {
        wsManager.addSearch(conn, { autoConnect: false });
      } catch {
        // Ignore invalid/over-limit entries
      }
    }
  }
};

const injectCookiesIntoAuthPartition = async () => {
  const poeSessionId = (store.get(STORE_KEYS.POE_SESSION_ID, "") || "").trim();
  const cfClearance = (store.get(STORE_KEYS.CF_CLEARANCE, "") || "").trim();
  if (!poeSessionId && !cfClearance) return;

  const authSession = session.fromPartition("persist:poe-auth");
  const expirationDate = Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 30;
  try {
    if (poeSessionId) {
      await authSession.cookies.set({
        url: BASE_URLS.SITE_ORIGIN,
        name: "POESESSID",
        value: poeSessionId,
        domain: ".pathofexile.com",
        path: "/",
        secure: true,
        httpOnly: true,
        expirationDate,
      });
    }
    if (cfClearance) {
      await authSession.cookies.set({
        url: BASE_URLS.SITE_ORIGIN,
        name: "cf_clearance",
        value: cfClearance,
        domain: ".pathofexile.com",
        path: "/",
        secure: true,
        httpOnly: true,
        expirationDate,
      });
    }
  } catch {
    // Ignore cookie injection error if partition unavailable
  }
};

const maskSecret = val => {
  const s = String(val || "").trim();
  if (!s) return "";
  return s.length <= 4 ? "••••" : `••••••${s.slice(-4)}`;
};

const getAuthSnapshot = () => {
  const sess = (store.get(STORE_KEYS.POE_SESSION_ID, "") || "").trim();
  const cf = (store.get(STORE_KEYS.CF_CLEARANCE, "") || "").trim();
  return {
    hasSession: Boolean(sess),
    hasCfClearance: Boolean(cf),
    sessionPreview: maskSecret(sess),
    cfPreview: maskSecret(cf),
    userAgent: store.get(STORE_KEYS.USER_AGENT, ""),
  };
};

const registerIpcHandlers = () => {
  ipcMain.handle(IPC_CHANNELS.GET_STATE, () => ({
    sockets: wsManager.getPublicSockets(),
    results: store.get(STORE_KEYS.RESULTS, []),
    bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
    ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
    diagnosticLogs: wsManager.getDiagnosticLogs(),
    settings: getSettingsSnapshot(),
    auth: getAuthSnapshot(),
    appVersion: app.getVersion(),
    updateState: updateService?.getState() || null,
  }));

  ipcMain.handle(IPC_CHANNELS.GET_SOCKETS, () => wsManager.getPublicSockets());

  ipcMain.handle(IPC_CHANNELS.WS_ADD, (_event, payload) => {
    const res = wsManager.addSearch(payload);
    syncPortableDataToFolder();
    sendToRenderer(IPC_CHANNELS.EVENT_DATA_SYNCED, {
      sockets: res,
      bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
      ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
      settings: getSettingsSnapshot(),
    });
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.WS_RENAME, (_event, { id, name }) => {
    const res = wsManager.renameSearch(id, name);
    syncPortableDataToFolder();
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.WS_SET_SOUND, (_event, { id, soundStyle }) => {
    const res = wsManager.setSearchSoundStyle(id, soundStyle);
    syncPortableDataToFolder();
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.WS_REMOVE, (_event, id) => {
    const res = wsManager.removeSearch(id);
    syncPortableDataToFolder();
    sendToRenderer(IPC_CHANNELS.EVENT_DATA_SYNCED, {
      sockets: res,
      bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
      ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
      settings: getSettingsSnapshot(),
    });
    return res;
  });

  ipcMain.handle(IPC_CHANNELS.WS_REMOVE_ALL, async () => {
    const choice = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      buttons: ["Cancel", "Delete All"],
      defaultId: 0,
      cancelId: 0,
      title: "Delete all searches",
      message: "Remove all saved PoE 1 & PoE 2 live searches?",
    });
    if (choice.response === 1) {
      return wsManager.removeAll();
    }
    return wsManager.getPublicSockets();
  });

  ipcMain.handle(IPC_CHANNELS.WS_RECONNECT, (_event, id) => {
    wsManager.reconnect(id);
    return wsManager.getPublicSockets();
  });

  ipcMain.handle(IPC_CHANNELS.WS_RECONNECT_ALL, () => {
    wsManager.reconnectAll();
    return wsManager.getPublicSockets();
  });

  ipcMain.handle(IPC_CHANNELS.WS_TOGGLE_PAUSE, (_event, id) =>
    wsManager.togglePause(id)
  );

  ipcMain.handle(IPC_CHANNELS.WS_SET_GAME_PAUSED, (_event, { game, paused }) =>
    wsManager.setGamePaused(game, paused)
  );

  ipcMain.handle(IPC_CHANNELS.DIAGNOSTICS_CLEAR, () => {
    wsManager.clearDiagnosticLogs();
    return [];
  });

  ipcMain.handle(IPC_CHANNELS.WS_UPDATE_LEAGUE, (_event, { game, league }) =>
    wsManager.updateLeagueForGame(game, league)
  );

  ipcMain.handle(IPC_CHANNELS.WS_IMPORT_YAML, async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile"],
      filters: [{ name: "YAML", extensions: ["yml", "yaml"] }],
    });
    if (res.canceled || !res.filePaths?.[0]) {
      return { imported: 0, skipped: 0, sockets: wsManager.getPublicSockets() };
    }

    const content = fs.readFileSync(res.filePaths[0], "utf8");
    const { valid, invalid } = parseSearchesYaml(content);
    let imported = 0;
    let skipped = invalid.length;

    for (const item of valid) {
      try {
        wsManager.addSearch(item, { autoConnect: false });
        imported += 1;
      } catch {
        skipped += 1;
      }
    }

    return { imported, skipped, sockets: wsManager.getPublicSockets() };
  });

  ipcMain.handle(IPC_CHANNELS.WS_EXPORT_YAML, async () => {
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: "poe-live-searches.yml",
      filters: [{ name: "YAML", extensions: ["yml", "yaml"] }],
    });
    if (res.canceled || !res.filePath) {
      return { exported: false };
    }
    const yml = exportSearchesYaml(wsManager.getPublicSockets());
    fs.writeFileSync(res.filePath, yml, "utf8");
    return { exported: true, path: res.filePath };
  });

  ipcMain.handle(IPC_CHANNELS.RESULTS_GET, () =>
    store.get(STORE_KEYS.RESULTS, [])
  );

  ipcMain.handle(IPC_CHANNELS.RESULTS_DELETE, (_event, id) => {
    const updated = store
      .get(STORE_KEYS.RESULTS, [])
      .filter(item => item.id !== id);
    store.set(STORE_KEYS.RESULTS, updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.RESULTS_CLEAR, async () => {
    const choice = await dialog.showMessageBox(mainWindow, {
      type: "warning",
      buttons: ["Cancel", "Clear All"],
      defaultId: 0,
      cancelId: 0,
      title: "Clear results",
      message: "Clear all recorded live search results?",
    });
    if (choice.response === 1) {
      store.set(STORE_KEYS.RESULTS, []);
      return [];
    }
    return store.get(STORE_KEYS.RESULTS, []);
  });

  ipcMain.handle(IPC_CHANNELS.TRADE_DIRECT_WHISPER, (_event, { game, token }) =>
    poeApi.sendTradeToken(game, token)
  );

  ipcMain.handle(IPC_CHANNELS.TRADE_TRAVEL_HIDEOUT, (_event, { game, token }) =>
    poeApi.sendTradeToken(game, token)
  );

  ipcMain.handle(IPC_CHANNELS.TRADE_COPY_CLIPBOARD, (_event, text) => {
    if (typeof text === "string" && text) {
      clipboard.writeText(text);
    }
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.TRADE_OPEN_EXTERNAL, (_event, url) => {
    if (typeof url === "string" && /^https?:\/\//i.test(url)) {
      return shell.openExternal(url);
    }
    return false;
  });

  ipcMain.handle(IPC_CHANNELS.TRADE_GET_LEAGUES, (_event, game) =>
    poeApi.fetchLeagues(game)
  );

  ipcMain.handle(IPC_CHANNELS.TRADE_GET_CURRENCIES, (_event, game) =>
    poeApi.fetchCurrencyMap(game)
  );

  ipcMain.handle(IPC_CHANNELS.AUTH_OPEN_LOGIN, async () => {
    const captured = await openPoeLoginWindow(mainWindow);
    if (!captured) return getAuthSnapshot();

    store.set(STORE_KEYS.POE_SESSION_ID, captured.poeSessionId);
    if (captured.cfClearance) {
      store.set(STORE_KEYS.CF_CLEARANCE, captured.cfClearance);
    }
    if (captured.userAgent) {
      store.set(STORE_KEYS.USER_AGENT, captured.userAgent);
    }

    const snapshot = getAuthSnapshot();
    sendToRenderer(IPC_CHANNELS.EVENT_AUTH_UPDATED, snapshot);
    wsManager.reconnectAll();
    return snapshot;
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_OPEN_CHROME, () =>
    shell.openExternal("https://www.pathofexile.com/my-account")
  );

  ipcMain.handle(IPC_CHANNELS.AUTH_SYNC_FROM_PARTITION, async (_event, ua) => {
    const authSession = session.fromPartition("persist:poe-auth");
    const cookies = await authSession.cookies.get({
      url: BASE_URLS.SITE_ORIGIN,
    });
    const sessionCookie = cookies.find(c => c.name === "POESESSID");
    if (!sessionCookie || !sessionCookie.value) {
      return { synced: false, auth: getAuthSnapshot() };
    }
    const cfCookie = cookies.find(c => c.name === "cf_clearance");
    const prevSess = store.get(STORE_KEYS.POE_SESSION_ID, "");
    const prevCf = store.get(STORE_KEYS.CF_CLEARANCE, "");
    const changed =
      prevSess !== sessionCookie.value ||
      (cfCookie?.value && prevCf !== cfCookie.value);

    store.set(STORE_KEYS.POE_SESSION_ID, sessionCookie.value);
    if (cfCookie?.value) {
      store.set(STORE_KEYS.CF_CLEARANCE, cfCookie.value);
    }
    if (typeof ua === "string" && ua.trim()) {
      store.set(STORE_KEYS.USER_AGENT, ua.trim());
    }

    const snapshot = getAuthSnapshot();
    if (changed) {
      sendToRenderer(IPC_CHANNELS.EVENT_AUTH_UPDATED, snapshot);
      wsManager.reconnectAll();
    }
    return { synced: true, changed, auth: snapshot };
  });

  ipcMain.handle(IPC_CHANNELS.BOOKMARKS_SAVE, (_event, folders) => {
    const safeFolders = Array.isArray(folders) ? folders : [];
    store.set(STORE_KEYS.BOOKMARK_FOLDERS, safeFolders);
    syncPortableDataToFolder();
    return safeFolders;
  });

  ipcMain.handle(IPC_CHANNELS.DATA_CHOOSE_FOLDER, async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ["openDirectory", "createDirectory"],
      title: "Choose Data Sync Folder (e.g. Google Drive / OneDrive / Local)",
    });
    if (res.canceled || !res.filePaths?.[0]) {
      return { changed: false, dataSyncDir: store.get(STORE_KEYS.DATA_SYNC_DIR, "") };
    }
    const chosen = res.filePaths[0];
    store.set(STORE_KEYS.DATA_SYNC_DIR, chosen);

    // If the chosen folder already has exile-live-data.json, load it; otherwise save current data there
    const existing = loadPortableData(chosen);
    if (existing) {
      applyPortableData(existing);
    } else {
      syncPortableDataToFolder();
    }

    const fullState = {
      changed: true,
      loadedExisting: Boolean(existing),
      dataSyncDir: chosen,
      sockets: wsManager.getPublicSockets(),
      bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
      ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
      settings: getSettingsSnapshot(),
    };
    sendToRenderer(IPC_CHANNELS.EVENT_DATA_SYNCED, fullState);
    return fullState;
  });

  ipcMain.handle(IPC_CHANNELS.DATA_SYNC_NOW, () => {
    const savedPath = syncPortableDataToFolder();
    if (!savedPath) {
      throw new Error("No Data Sync Folder set yet. Choose a folder first.");
    }
    return { saved: true, path: savedPath };
  });

  ipcMain.handle(IPC_CHANNELS.DATA_FETCH_NOW, () => {
    const dir = store.get(STORE_KEYS.DATA_SYNC_DIR, "");
    const loaded = loadPortableData(dir);
    if (!loaded) {
      throw new Error("No exile-live-data.json found in the selected folder.");
    }
    applyPortableData(loaded);
    const fullState = {
      fetched: true,
      sockets: wsManager.getPublicSockets(),
      bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
      ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
      settings: getSettingsSnapshot(),
    };
    sendToRenderer(IPC_CHANNELS.EVENT_DATA_SYNCED, fullState);
    return fullState;
  });

  ipcMain.handle(IPC_CHANNELS.DATA_OPEN_FOLDER, () => {
    const dir = store.get(STORE_KEYS.DATA_SYNC_DIR, "");
    if (dir && fs.existsSync(dir)) {
      return shell.openPath(dir);
    }
    return "";
  });

  ipcMain.handle(IPC_CHANNELS.PRICE_CHECK_CLIPBOARD, () =>
    clipboard.readText()
  );

  ipcMain.handle(IPC_CHANNELS.OVERLAY_HIDE, () => {
    overlayController?.hide();
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.OVERLAY_READY, () =>
    overlayController ? overlayController.markRendererReady() : null
  );

  ipcMain.handle(IPC_CHANNELS.OVERLAY_SET_COMPARE_COUNT, (_event, count) =>
    overlayController ? overlayController.setCompareCount(count) : null
  );

  ipcMain.handle(IPC_CHANNELS.ALERT_POPUP_READY, () =>
    alertPopupController ? alertPopupController.markReady() : null
  );

  ipcMain.handle(IPC_CHANNELS.ALERT_POPUP_HIDE, () => {
    alertPopupController?.hide();
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.ALERT_POPUP_HOVER, (_event, hovered) => {
    alertPopupController?.setHovered(Boolean(hovered));
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_SHOW_MAIN, () => {
    showMainWindow();
    return true;
  });

  ipcMain.handle(IPC_CHANNELS.UPDATE_CHECK, () =>
    updateService ? updateService.checkForUpdates() : null
  );

  ipcMain.handle(IPC_CHANNELS.UPDATE_DOWNLOAD, () =>
    updateService ? updateService.downloadUpdate() : null
  );

  ipcMain.handle(IPC_CHANNELS.UPDATE_INSTALL, () =>
    updateService ? updateService.installUpdate() : false
  );

  ipcMain.handle(
    IPC_CHANNELS.PRICE_CHECK_PARSE,
    async (_event, { rawText, liveListing, fallbackGame }) => {
      const parsedItem = liveListing
        ? itemFromLiveListing(liveListing)
        : parseClipboardItemText(rawText);

      if (!parsedItem) {
        return { parsedItem: null, matchedStats: [], game: fallbackGame || "poe2" };
      }

      const detectMode = store.get(STORE_KEYS.GAME_DETECT_MODE, "auto");
      let resolvedGame = fallbackGame || store.get(STORE_KEYS.ACTIVE_GAME, "poe2");
      if (detectMode === "auto") {
        if (parsedItem.detectedGame) {
          resolvedGame = parsedItem.detectedGame;
        } else if (!fallbackGame) {
          const running = await detectRunningPoeGame();
          if (running) resolvedGame = running;
        }
      }

      const isCurrencyItem = Boolean(
        parsedItem.isCurrency ||
          parsedItem.rarity === "Currency" ||
          parsedItem.isExpeditionCurrency
      );
      if (!isCurrencyItem && !statIndexCache[resolvedGame]) {
        const statsGroups = await poeApi.fetchStatsData(resolvedGame);
        statIndexCache[resolvedGame] = buildStatIndex(statsGroups);
      }

      if (!baseTypeIndexCache[resolvedGame]) {
        try {
          const itemsGroups = await poeApi.fetchItemsData(resolvedGame);
          baseTypeIndexCache[resolvedGame] = buildBaseTypeIndex(itemsGroups);
        } catch {
          baseTypeIndexCache[resolvedGame] = null;
        }
      }

      let enrichedItem = parsedItem;
      const isSpecialBaseClass = /(tablet|waystone|logbook|currency|essence|rune|soul core|omen|catalyst|distilled|socketable|artifact)/i.test(
        String(parsedItem.itemClass || "")
      );
      if (
        baseTypeIndexCache[resolvedGame] &&
        (parsedItem.rarity === "Magic" ||
          parsedItem.rarity === "Normal" ||
          isCurrencyItem ||
          isSpecialBaseClass)
      ) {
        const canonical = resolveCanonicalBaseType(
          parsedItem.baseType,
          baseTypeIndexCache[resolvedGame]
        );
        if (canonical) {
          enrichedItem = {
            ...parsedItem,
            resolvedBaseType: canonical,
            baseTypeResolved: true,
          };
        }
      }

      const matchedStats = isCurrencyItem
        ? []
        : matchItemModsToStats(enrichedItem, statIndexCache[resolvedGame]);

      return { parsedItem: enrichedItem, matchedStats, game: resolvedGame };
    }
  );

  ipcMain.handle(
    IPC_CHANNELS.PRICE_CHECK_RUN,
    async (_event, { game, league, parsedItem, customFilters, searchOptions }) => {
      const targetGame = game === "poe1" ? "poe1" : "poe2";
      const targetLeague = league || "Standard";
      const isCurrencyItem = Boolean(
        parsedItem?.isCurrency ||
          parsedItem?.rarity === "Currency" ||
          parsedItem?.isExpeditionCurrency
      );
      const rates = await currencyRateService.getRates(targetGame, targetLeague);

      let queryBody = buildTradeSearchQuery(parsedItem, customFilters || [], {
        game: targetGame,
        relaxFactor: 0.8,
        customFilters,
        searchOptions,
      });

      let searchRes = { queryId: "", total: 0, items: [] };
      let currencySearchError = null;
      try {
        searchRes = await poeApi.searchAndFetchComparables(
          targetGame,
          targetLeague,
          queryBody,
          { maxItems: 10 }
        );
      } catch (err) {
        if (!isCurrencyItem) throw err;
        currencySearchError = err;
      }

      let relaxed = false;
      // Auto-relaxation if <3 live listings matched on a Rare item (only when user didn't lock explicit options)
      if (
        searchRes.items.length < 3 &&
        parsedItem?.rarity === "Rare" &&
        !searchOptions?.manualSearch &&
        Array.isArray(customFilters) &&
        customFilters.some(f => f.enabled)
      ) {
        relaxed = true;
        const relaxedFilters = customFilters.map(f => ({
          ...f,
          min:
            Number.isFinite(f.value) && f.value > 0
              ? Math.max(1, Math.floor(f.value * 0.65))
              : "",
          max: "",
        }));
        queryBody = buildTradeSearchQuery(parsedItem, relaxedFilters, {
          game: targetGame,
          relaxFactor: 0.65,
          customFilters: relaxedFilters,
          searchOptions,
        });
        const retryRes = await poeApi.searchAndFetchComparables(
          targetGame,
          targetLeague,
          queryBody,
          { maxItems: 10 }
        );
        if (retryRes.items.length > searchRes.items.length) {
          searchRes = retryRes;
        }
      }

      const parsedComps = searchRes.items.map(parseListingItem);
      const ignoredSellers = store.get(STORE_KEYS.IGNORED_SELLERS, []);

      let prediction = predictMarketPrice(parsedItem, parsedComps, {
        game: targetGame,
        rates,
        ignoredSellers,
      });
      let currencyRateNote = "";
      const rateKey = isCurrencyItem
        ? lookupCurrencyRateKey(parsedItem?.resolvedBaseType || parsedItem?.baseType)
        : null;
      const liveUnitBase =
        rateKey && Number.isFinite(rates?.[rateKey]) && rates[rateKey] > 0
          ? rates[rateKey]
          : null;

      if (isCurrencyItem && parsedComps.length === 0 && liveUnitBase !== null) {
        const formatted = formatBasePrice(liveUnitBase, targetGame, rates);
        prediction = {
          ...prediction,
          fair: { ...formatted, baseAmount: liveUnitBase },
          low: { ...formatted, baseAmount: liveUnitBase },
          high: { ...formatted, baseAmount: liveUnitBase },
          fairBase: liveUnitBase,
          lowBase: liveUnitBase,
          highBase: liveUnitBase,
          confidence: "High",
          reasons: ["Live currency exchange rate"],
        };
        currencyRateNote = "Exchange rate";
      } else if (isCurrencyItem && parsedComps.length === 0 && currencySearchError) {
        throw currencySearchError;
      }

      const stackSize =
        Number.isFinite(parsedItem?.stackSize) && parsedItem.stackSize > 1
          ? parsedItem.stackSize
          : null;
      const unitBaseForStack =
        Number.isFinite(prediction?.fairBase) && prediction.fairBase > 0
          ? prediction.fairBase
          : liveUnitBase;
      const stackTotal =
        stackSize && Number.isFinite(unitBaseForStack) && unitBaseForStack > 0
          ? formatBasePrice(unitBaseForStack * stackSize, targetGame, rates)
          : null;

      const listedBasePrice = parsedItem?.listedPriceAmount
        ? normalizePriceToBase(
            parsedItem.listedPriceAmount,
            parsedItem.listedPriceCurrency,
            rates
          )
        : null;

      const encodedLeague = encodeURIComponent(targetLeague);
      const tradeUrl = searchRes.queryId
        ? targetGame === "poe2"
          ? `${BASE_URLS.SITE_ORIGIN}/trade2/search/poe2/${encodedLeague}/${searchRes.queryId}`
          : `${BASE_URLS.SITE_ORIGIN}/trade/search/${encodedLeague}/${searchRes.queryId}`
        : "";

      return {
        game: targetGame,
        league: targetLeague,
        total: searchRes.total,
        relaxed,
        tradeUrl,
        listedBasePrice,
        rates,
        stackSize,
        stackTotal,
        currencyRateNote,
        prediction,
      };
    }
  );

  ipcMain.handle(IPC_CHANNELS.BOOKMARKS_IMPORT_BT_FILE, async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile"],
      filters: [{ name: "JSON / Text", extensions: ["json", "txt"] }],
    });
    if (res.canceled || !res.filePaths?.[0]) return null;
    return fs.readFileSync(res.filePaths[0], "utf8");
  });

  ipcMain.handle(IPC_CHANNELS.BACKUP_EXPORT, async () => {
    const res = await dialog.showSaveDialog(mainWindow, {
      defaultPath: "exile-live-backup.json",
      filters: [{ name: "JSON Backup", extensions: ["json"] }],
    });
    if (res.canceled || !res.filePath) return { exported: false };

    const backup = {
      version: 3,
      exportedAt: new Date().toISOString(),
      wsConnections: store.get(STORE_KEYS.WS_CONNECTIONS, []),
      bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
      ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
      settings: getSettingsSnapshot(),
    };
    fs.writeFileSync(res.filePath, JSON.stringify(backup, null, 2), "utf8");
    return { exported: true, path: res.filePath };
  });

  ipcMain.handle(IPC_CHANNELS.BACKUP_IMPORT, async () => {
    const res = await dialog.showOpenDialog(mainWindow, {
      properties: ["openFile"],
      filters: [{ name: "JSON Backup", extensions: ["json"] }],
    });
    if (res.canceled || !res.filePaths?.[0]) return { imported: false };

    const raw = fs.readFileSync(res.filePaths[0], "utf8");
    const backup = JSON.parse(raw);
    if (!backup || typeof backup !== "object") {
      throw new Error("Invalid backup file.");
    }

    if (Array.isArray(backup.bookmarkFolders)) {
      store.set(STORE_KEYS.BOOKMARK_FOLDERS, backup.bookmarkFolders);
    }
    if (Array.isArray(backup.ignoredSellers)) {
      store.set(STORE_KEYS.IGNORED_SELLERS, backup.ignoredSellers);
    }
    if (Array.isArray(backup.wsConnections)) {
      wsManager.removeAll();
      for (const s of backup.wsConnections) {
        try {
          wsManager.addSearch(s, { autoConnect: false });
        } catch {
          // Skip invalid or over-limit entries
        }
      }
    }

    return {
      imported: true,
      sockets: wsManager.getPublicSockets(),
      bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
      ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
    };
  });

  ipcMain.handle(IPC_CHANNELS.SELLER_IGNORE, (_event, seller) => {
    const trimmed = String(seller || "").trim();
    if (!trimmed) return store.get(STORE_KEYS.IGNORED_SELLERS, []);
    const current = store.get(STORE_KEYS.IGNORED_SELLERS, []);
    const exists = current.some(
      s => s.toLowerCase() === trimmed.toLowerCase()
    );
    const updated = exists ? current : [trimmed, ...current];
    store.set(STORE_KEYS.IGNORED_SELLERS, updated);
    // Also remove existing listings from that seller from the current feed
    const cleanedResults = store
      .get(STORE_KEYS.RESULTS, [])
      .filter(
        r => (r.seller || "").trim().toLowerCase() !== trimmed.toLowerCase()
      );
    store.set(STORE_KEYS.RESULTS, cleanedResults);
    sendToRenderer(IPC_CHANNELS.EVENT_RESULTS_UPDATE, cleanedResults);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.SELLER_UNIGNORE, (_event, seller) => {
    const target = String(seller || "").trim().toLowerCase();
    const updated = store
      .get(STORE_KEYS.IGNORED_SELLERS, [])
      .filter(s => s.toLowerCase() !== target);
    store.set(STORE_KEYS.IGNORED_SELLERS, updated);
    return updated;
  });

  ipcMain.handle(IPC_CHANNELS.AUTH_OPEN_EXTENSION_FOLDER, () => {
    const extDir = path.join(app.getAppPath(), "chrome-extension");
    return shell.openPath(extDir);
  });

  ipcMain.handle(
    IPC_CHANNELS.AUTH_SAVE_CREDENTIALS,
    (_event, { poeSessionId, cfClearance, userAgent }) => {
      if (typeof poeSessionId === "string" && poeSessionId.trim()) {
        store.set(STORE_KEYS.POE_SESSION_ID, poeSessionId.trim());
      }
      if (typeof cfClearance === "string" && cfClearance.trim()) {
        store.set(STORE_KEYS.CF_CLEARANCE, cfClearance.trim());
      }
      if (typeof userAgent === "string") {
        store.set(STORE_KEYS.USER_AGENT, userAgent.trim());
      }
      injectCookiesIntoAuthPartition();
      const snapshot = getAuthSnapshot();
      wsManager.reconnectAll();
      return snapshot;
    }
  );

  ipcMain.handle(IPC_CHANNELS.AUTH_CLEAR_CREDENTIALS, () => {
    store.delete(STORE_KEYS.POE_SESSION_ID);
    store.delete(STORE_KEYS.CF_CLEARANCE);
    store.delete(STORE_KEYS.USER_AGENT);
    for (const s of wsManager.getPublicSockets()) {
      wsManager.disconnect(s.id);
    }
    return getAuthSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_SAVE, (_event, nextSettings) => {
    if ("copyWhisper" in nextSettings) {
      store.set(STORE_KEYS.COPY_WHISPER, Boolean(nextSettings.copyWhisper));
    }
    if ("inAppNotifications" in nextSettings) {
      store.set(
        STORE_KEYS.IN_APP_NOTIFICATIONS,
        Boolean(nextSettings.inAppNotifications)
      );
    }
    if ("soundEnabled" in nextSettings) {
      store.set(STORE_KEYS.SOUND_ENABLED, Boolean(nextSettings.soundEnabled));
    }
    if ("soundVolume" in nextSettings) {
      const vol = Math.max(0, Math.min(100, Number(nextSettings.soundVolume) || 0));
      store.set(STORE_KEYS.SOUND_VOLUME, vol);
    }
    if ("soundStyle" in nextSettings) {
      const allowed = new Set(["marimba", "drop", "bell"]);
      const style = allowed.has(nextSettings.soundStyle)
        ? nextSettings.soundStyle
        : "marimba";
      store.set(STORE_KEYS.SOUND_STYLE, style);
    }
    if ("activeGame" in nextSettings) {
      const game = nextSettings.activeGame === "poe1" ? "poe1" : "poe2";
      store.set(STORE_KEYS.ACTIVE_GAME, game);
    }
    if ("windowsNotifications" in nextSettings) {
      store.set(
        STORE_KEYS.WINDOWS_NOTIFICATIONS,
        Boolean(nextSettings.windowsNotifications)
      );
    }
    if ("resultsLimit" in nextSettings) {
      const limit = Math.max(10, Math.min(1000, Number(nextSettings.resultsLimit) || 100));
      store.set(STORE_KEYS.RESULTS_LIMIT, limit);
    }
    if ("notificationIntervalMs" in nextSettings) {
      const ms = Math.max(0, Math.min(30000, Number(nextSettings.notificationIntervalMs) || 5000));
      store.set(STORE_KEYS.NOTIFICATION_INTERVAL_MS, ms);
    }
    if ("contactEmail" in nextSettings) {
      store.set(STORE_KEYS.CONTACT_EMAIL, String(nextSettings.contactEmail || "").trim());
    }
    if ("disableGpu" in nextSettings) {
      store.set(STORE_KEYS.DISABLE_GPU, Boolean(nextSettings.disableGpu));
    }
    if ("gameDetectMode" in nextSettings) {
      store.set(
        STORE_KEYS.GAME_DETECT_MODE,
        nextSettings.gameDetectMode === "manual" ? "manual" : "auto"
      );
    }
    if ("chatHotkeys" in nextSettings) {
      store.set(
        STORE_KEYS.CHAT_HOTKEYS,
        sanitizeChatHotkeys(nextSettings.chatHotkeys)
      );
      if (typeof syncGameHotkeys === "function") {
        syncGameHotkeys(win32Bridge?.getFocusedGame?.() || "other");
      }
    }
    syncPortableDataToFolder();
    return getSettingsSnapshot();
  });

  ipcMain.handle(IPC_CHANNELS.WINDOW_SET_ALWAYS_ON_TOP, (_event, enabled) => {
    const next = Boolean(enabled);
    store.set(STORE_KEYS.ALWAYS_ON_TOP, next);
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.setAlwaysOnTop(next, "floating");
    }
    return next;
  });

  ipcMain.handle(IPC_CHANNELS.SETTINGS_TEST_NOTIFICATION, () => {
    new Notification({
      title: "POE Kit",
      body: "Windows notifications are working for PoE 1 & PoE 2.",
    }).show();
    return true;
  });
};

const getTrayIcon = () => {
  if (!trayIconImage) {
    trayIconImage = nativeImage.createFromBuffer(createTrayIconPngBuffer(32));
  }
  return trayIconImage;
};

const showMainWindow = () => {
  if (!mainWindow || mainWindow.isDestroyed()) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
};

const setupTray = () => {
  if (tray) return tray;
  tray = new Tray(getTrayIcon());
  tray.setToolTip("POE Kit — PoE 1 & PoE 2");

  const contextMenu = Menu.buildFromTemplate([
    { label: "Show POE Kit", click: () => showMainWindow() },
    {
      label: "Check for Updates",
      click: () => {
        showMainWindow();
        updateService?.checkForUpdates().catch(() => {});
      },
    },
    { type: "separator" },
    {
      label: "Quit POE Kit",
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);

  tray.setContextMenu(contextMenu);
  tray.on("click", () => {
    if (mainWindow && !mainWindow.isDestroyed() && mainWindow.isVisible()) {
      mainWindow.hide();
    } else {
      showMainWindow();
    }
  });
  tray.on("double-click", () => showMainWindow());
  return tray;
};

const createMainWindow = () => {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 820,
    minWidth: 920,
    minHeight: 620,
    show: false,
    backgroundColor: "#0a0e15",
    icon: getTrayIcon(),
    title: "POE Kit (PoE 1 & PoE 2)",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      webviewTag: false,
      backgroundThrottling: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  if (process.env.NODE_ENV === "development") {
    mainWindow.loadURL("http://localhost:5173");
    mainWindow.webContents.openDevTools();
  } else {
    mainWindow.removeMenu();
    mainWindow.loadFile(path.join(__dirname, "../dist-renderer/index.html"));
  }

  // Minimize to System Tray (right side of taskbar) so app stays warm & off taskbar
  mainWindow.on("minimize", event => {
    event.preventDefault();
    mainWindow.hide();
  });

  // Closing the window hides to System Tray unless explicitly quitting from Tray menu
  mainWindow.on("close", event => {
    if (!isQuitting) {
      event.preventDefault();
      mainWindow.hide();
    }
  });

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
};

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    showMainWindow();
  });

  app.whenReady().then(() => {
    const userDataDir = app.getPath("userData");
    const configPath = path.join(userDataDir, "config.json");
    // Auto-migrate saved config from legacy "PoE Live Search Manager" userData folder
    try {
      const legacyConfigPath = path.join(
        path.dirname(userDataDir),
        "PoE Live Search Manager",
        "config.json"
      );
      if (!fs.existsSync(configPath) && fs.existsSync(legacyConfigPath)) {
        fs.mkdirSync(userDataDir, { recursive: true });
        fs.copyFileSync(legacyConfigPath, configPath);
      }
    } catch {
      // Ignore migration error if legacy folder inaccessible
    }
    store = new ConfigStore(configPath);

    poeApi = createPoeApi({
      store,
      onRateLimitChange: (game, isLimited) => {
        sendToRenderer(IPC_CHANNELS.EVENT_RATE_LIMIT, { game, isLimited });
      },
    });

    wsManager = createWsManager({
      store,
      poeApi,
      WebSocketCtor: WebSocket,
      onSocketState: payload =>
        sendToRenderer(IPC_CHANNELS.EVENT_SOCKET_STATE, payload),
      onResultsUpdate: results =>
        sendToRenderer(IPC_CHANNELS.EVENT_RESULTS_UPDATE, results),
      onNewListing: item => {
        sendToRenderer(IPC_CHANNELS.EVENT_NEW_LISTING, item);
        if (store.get(STORE_KEYS.IN_APP_NOTIFICATIONS, true)) {
          alertPopupController?.showAlert(item);
        }
      },
      onDiagnosticLog: entry =>
        sendToRenderer(IPC_CHANNELS.EVENT_DIAGNOSTIC_LOG, entry),
      onError: message => sendToRenderer(IPC_CHANNELS.EVENT_ERROR, message),
      onNotify: ({ title, body }) => {
        new Notification({ title, body }).show();
      },
      onCopy: text => clipboard.writeText(text),
    });

    wsManager.loadFromStore();

    injectCookiesIntoAuthPartition();
    registerIpcHandlers();
    createMainWindow();
    setupTray();

    // Defer Google Drive sync check so slow/waking G:\My Drive never stalls startup
    setImmediate(() => {
      if (!store.get(STORE_KEYS.DATA_SYNC_DIR, "") && fs.existsSync("G:\\My Drive")) {
        store.set(STORE_KEYS.DATA_SYNC_DIR, DEFAULT_DRIVE_SYNC_DIR);
      }
      const syncDir = store.get(STORE_KEYS.DATA_SYNC_DIR, "");
      if (syncDir) {
        const existingData = loadPortableData(syncDir);
        if (existingData) {
          applyPortableData(existingData);
          sendToRenderer(IPC_CHANNELS.EVENT_DATA_SYNCED, {
            sockets: wsManager.getPublicSockets(),
            bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
            ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
            settings: getSettingsSnapshot(),
          });
        } else {
          syncPortableDataToFolder();
        }
      }
    });

    localBridge = createLocalBridge({
      onSyncSession: ({ poeSessionId, cfClearance, userAgent }) => {
        store.set(STORE_KEYS.POE_SESSION_ID, poeSessionId);
        if (cfClearance) store.set(STORE_KEYS.CF_CLEARANCE, cfClearance);
        if (userAgent) store.set(STORE_KEYS.USER_AGENT, userAgent);
        injectCookiesIntoAuthPartition();
        const snapshot = getAuthSnapshot();
        sendToRenderer(IPC_CHANNELS.EVENT_AUTH_UPDATED, snapshot);
        wsManager.reconnectAll();
      },
      onAddSearch: ({ searchUrl, name }) => {
        const sockets = wsManager.addSearch({ searchUrl, name });
        syncPortableDataToFolder();
        sendToRenderer(IPC_CHANNELS.EVENT_DATA_SYNCED, {
          sockets,
          bookmarkFolders: store.get(STORE_KEYS.BOOKMARK_FOLDERS, []),
          ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
          settings: getSettingsSnapshot(),
        });
      },
      onAddBookmark: ({ searchUrl, name }) => {
        const parsed = parseTradeUrl(searchUrl);
        if (!parsed) throw new Error("Invalid PoE 1 or PoE 2 trade URL");
        const folders = store.get(STORE_KEYS.BOOKMARK_FOLDERS, []);
        const newBm = {
          id: crypto.randomUUID(),
          title: name || parsed.searchId.slice(0, 12),
          searchUrl,
          game: parsed.game,
        };
        const existingIdx = folders.findIndex(
          f => f.title === "Chrome Captures" && f.game === parsed.game
        );
        const nextFolders =
          existingIdx >= 0
            ? folders.map((f, idx) =>
                idx === existingIdx
                  ? { ...f, bookmarks: [newBm, ...f.bookmarks] }
                  : f
              )
            : [
                {
                  id: crypto.randomUUID(),
                  title: "Chrome Captures",
                  game: parsed.game,
                  bookmarks: [newBm],
                },
                ...folders,
              ];
        store.set(STORE_KEYS.BOOKMARK_FOLDERS, nextFolders);
        syncPortableDataToFolder();
        sendToRenderer(IPC_CHANNELS.EVENT_DATA_SYNCED, {
          sockets: wsManager.getPublicSockets(),
          bookmarkFolders: nextFolders,
          ignoredSellers: store.get(STORE_KEYS.IGNORED_SELLERS, []),
          settings: getSettingsSnapshot(),
        });
      },
    });
    localBridge.start().catch(err => {
      sendToRenderer(
        IPC_CHANNELS.EVENT_ERROR,
        `Chrome sync bridge failed to start on 127.0.0.1:49152 (${err.message})`
      );
    });

    if (store.get(STORE_KEYS.ALWAYS_ON_TOP, false) && mainWindow) {
      mainWindow.setAlwaysOnTop(true, "floating");
    }

    // Create controllers; defer pre-warming hidden overlay/alert renderers by 2s so startup is instant
    overlayController = createOverlayController({
      preloadPath: path.join(__dirname, "preload.cjs"),
      rendererHtmlPath: path.join(__dirname, "../dist-renderer/index.html"),
    });
    alertPopupController = createAlertPopupController({
      preloadPath: path.join(__dirname, "preload.cjs"),
      rendererHtmlPath: path.join(__dirname, "../dist-renderer/index.html"),
    });
    setTimeout(() => {
      overlayController?.ensureWindow();
      alertPopupController?.ensureWindow();
    }, 2000);

    // Auto-update service (GitHub Releases + electron-updater)
    updateService = createUpdateService({
      currentVersion: app.getVersion(),
      isPackaged: app.isPackaged,
      onStatus: nextState => {
        sendToRenderer(IPC_CHANNELS.EVENT_UPDATE_STATUS, nextState);
      },
      openExternal: url => {
        shell.openExternal(url);
      },
    });
    setTimeout(() => {
      updateService?.checkForUpdates().catch(() => {});
    }, 10000);

    const handleInGameCtrlD = async focusedGame => {
      const prevClip = clipboard.readText();
      clipboard.writeText("");

      const cursorPt = await win32Bridge?.triggerCopy();
      let copiedText = "";
      for (let i = 0; i < 24; i += 1) {
        await new Promise(r => setTimeout(r, 15));
        const cur = clipboard.readText();
        if (cur && cur.trim()) {
          copiedText = cur;
          break;
        }
      }

      if (prevClip) {
        clipboard.writeText(prevClip);
      }

      if (!copiedText) return;
      overlayController?.showAtCursor(
        {
          rawText: copiedText,
          preferredGame: focusedGame === "poe1" ? "poe1" : "poe2",
        },
        cursorPt
      );
    };

    const unregisterChatHotkeys = () => {
      for (const acc of Array.from(registeredChatKeys)) {
        try {
          if (globalShortcut.isRegistered(acc)) {
            globalShortcut.unregister(acc);
          }
        } catch {
          // Ignore unregister error
        }
        registeredChatKeys.delete(acc);
      }
    };

    syncGameHotkeys = focusedGame => {
      unregisterChatHotkeys();
      if (focusedGame === "poe1" || focusedGame === "poe2") {
        try {
          if (!globalShortcut.isRegistered("CommandOrControl+D")) {
            globalShortcut.register("CommandOrControl+D", () => {
              handleInGameCtrlD(focusedGame);
            });
          }
        } catch {
          // Ignore if Ctrl+D claimed by another overlay
        }

        const hotkeys = sanitizeChatHotkeys(
          store.get(STORE_KEYS.CHAT_HOTKEYS, DEFAULT_CHAT_HOTKEYS)
        );
        for (const hk of hotkeys) {
          if (!hk.enabled || !hk.key || !hk.command) continue;
          try {
            if (!globalShortcut.isRegistered(hk.key)) {
              const ok = globalShortcut.register(hk.key, () => {
                win32Bridge?.sendChatCommand(hk.command);
              });
              if (ok) {
                registeredChatKeys.add(hk.key);
              }
            }
          } catch {
            // Ignore invalid/claimed accelerator
          }
        }
      } else {
        try {
          if (globalShortcut.isRegistered("CommandOrControl+D")) {
            globalShortcut.unregister("CommandOrControl+D");
          }
        } catch {
          // Ignore
        }
      }
    };

    const helperBin = resolveWin32HelperPath(app.getAppPath());
    if (helperBin) {
      win32Bridge = createWin32Bridge({
        binaryPath: helperBin,
        onFocusChange: focusedGame => {
          syncGameHotkeys(focusedGame);
        },
      });
      win32Bridge.start();
    }

    // Global hotkey: Ctrl+Shift+Space snipes the newest unused, fresh live hit
    try {
      globalShortcut.register("CommandOrControl+Shift+Space", () => {
        const results = store.get(STORE_KEYS.RESULTS, []);
        if (!Array.isArray(results) || results.length === 0) return;
        const candidate = findSnipeCandidate(results, usedSnipeIds);
        if (!candidate) {
          const fallback = results.find(r => r && typeof r.whisperMessage === "string" && r.whisperMessage.trim());
          if (fallback) clipboard.writeText(fallback.whisperMessage);
          return;
        }
        const token = candidate.hideoutToken || candidate.whisperToken;
        usedSnipeIds.add(token);
        // Keep the used-token set bounded (oldest entries evicted first)
        if (usedSnipeIds.size > MAX_USED_SNIPE_IDS) {
          for (const oldToken of usedSnipeIds) {
            usedSnipeIds.delete(oldToken);
            if (usedSnipeIds.size <= MAX_USED_SNIPE_IDS) break;
          }
        }
        poeApi.sendTradeToken(candidate.game, token).catch(err => {
          // Transient failure: allow the same listing to be sniped again
          usedSnipeIds.delete(token);
          sendToRenderer(IPC_CHANNELS.EVENT_ERROR, err.message);
        });
      });
      // Fallback hotkey: Ctrl+Shift+D opens floating overlay from existing clipboard
      globalShortcut.register("CommandOrControl+Shift+D", () => {
        const text = clipboard.readText();
        if (!text) return;
        overlayController?.showAtCursor({ rawText: text });
      });
    } catch {
      // Ignore if hotkey is claimed by another app
    }

    // Searches stay paused on startup until the user clicks Play on the ones they want
    // (wsManager.loadFromStore() loads all saved searches in paused state)
  });

  app.on("before-quit", () => {
    isQuitting = true;
    globalShortcut.unregisterAll();
    win32Bridge?.stop();
    overlayController?.destroy();
    alertPopupController?.destroy();
    if (tray) {
      tray.destroy();
      tray = null;
    }
    if (localBridge) {
      localBridge.stop();
    }
  });

  app.on("window-all-closed", () => {
    // Stay alive in System Tray until user selects "Quit POE Kit"
  });
}
