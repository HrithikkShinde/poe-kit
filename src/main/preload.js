import { contextBridge, ipcRenderer } from "electron";
import { IPC_CHANNELS } from "../shared/constants.js";

const subscribe = (channel, callback) => {
  const listener = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
};

contextBridge.exposeInMainWorld("poeApi", {
  getState: () => ipcRenderer.invoke(IPC_CHANNELS.GET_STATE),
  getSockets: () => ipcRenderer.invoke(IPC_CHANNELS.GET_SOCKETS),
  addSearch: payload => ipcRenderer.invoke(IPC_CHANNELS.WS_ADD, payload),
  renameSearch: payload => ipcRenderer.invoke(IPC_CHANNELS.WS_RENAME, payload),
  setSearchSound: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.WS_SET_SOUND, payload),
  removeSearch: id => ipcRenderer.invoke(IPC_CHANNELS.WS_REMOVE, id),
  removeAllSearches: () => ipcRenderer.invoke(IPC_CHANNELS.WS_REMOVE_ALL),
  reconnectSearch: id => ipcRenderer.invoke(IPC_CHANNELS.WS_RECONNECT, id),
  reconnectAllSearches: () => ipcRenderer.invoke(IPC_CHANNELS.WS_RECONNECT_ALL),
  togglePauseSearch: id => ipcRenderer.invoke(IPC_CHANNELS.WS_TOGGLE_PAUSE, id),
  setGamePaused: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.WS_SET_GAME_PAUSED, payload),
  updateLeague: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.WS_UPDATE_LEAGUE, payload),
  clearDiagnosticLogs: () =>
    ipcRenderer.invoke(IPC_CHANNELS.DIAGNOSTICS_CLEAR),
  importYaml: () => ipcRenderer.invoke(IPC_CHANNELS.WS_IMPORT_YAML),
  exportYaml: () => ipcRenderer.invoke(IPC_CHANNELS.WS_EXPORT_YAML),

  getResults: () => ipcRenderer.invoke(IPC_CHANNELS.RESULTS_GET),
  deleteResult: id => ipcRenderer.invoke(IPC_CHANNELS.RESULTS_DELETE, id),
  clearResults: () => ipcRenderer.invoke(IPC_CHANNELS.RESULTS_CLEAR),

  sendDirectWhisper: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.TRADE_DIRECT_WHISPER, payload),
  travelToHideout: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.TRADE_TRAVEL_HIDEOUT, payload),
  copyToClipboard: text =>
    ipcRenderer.invoke(IPC_CHANNELS.TRADE_COPY_CLIPBOARD, text),
  openExternal: url =>
    ipcRenderer.invoke(IPC_CHANNELS.TRADE_OPEN_EXTERNAL, url),
  getLeagues: game => ipcRenderer.invoke(IPC_CHANNELS.TRADE_GET_LEAGUES, game),
  getCurrencies: game =>
    ipcRenderer.invoke(IPC_CHANNELS.TRADE_GET_CURRENCIES, game),

  openLoginWindow: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_OPEN_LOGIN),
  syncAuthFromPartition: userAgent =>
    ipcRenderer.invoke(IPC_CHANNELS.AUTH_SYNC_FROM_PARTITION, userAgent),
  openChromeLogin: () => ipcRenderer.invoke(IPC_CHANNELS.AUTH_OPEN_CHROME),
  openExtensionFolder: () =>
    ipcRenderer.invoke(IPC_CHANNELS.AUTH_OPEN_EXTENSION_FOLDER),
  saveCredentials: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.AUTH_SAVE_CREDENTIALS, payload),
  clearCredentials: () =>
    ipcRenderer.invoke(IPC_CHANNELS.AUTH_CLEAR_CREDENTIALS),

  saveSettings: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_SAVE, payload),
  testNotification: () =>
    ipcRenderer.invoke(IPC_CHANNELS.SETTINGS_TEST_NOTIFICATION),
  setAlwaysOnTop: enabled =>
    ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SET_ALWAYS_ON_TOP, enabled),
  saveBookmarks: folders =>
    ipcRenderer.invoke(IPC_CHANNELS.BOOKMARKS_SAVE, folders),
  importBetterTradingFile: () =>
    ipcRenderer.invoke(IPC_CHANNELS.BOOKMARKS_IMPORT_BT_FILE),
  exportFullBackup: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_EXPORT),
  importFullBackup: () => ipcRenderer.invoke(IPC_CHANNELS.BACKUP_IMPORT),
  ignoreSeller: seller =>
    ipcRenderer.invoke(IPC_CHANNELS.SELLER_IGNORE, seller),
  unignoreSeller: seller =>
    ipcRenderer.invoke(IPC_CHANNELS.SELLER_UNIGNORE, seller),
  chooseDataFolder: () => ipcRenderer.invoke(IPC_CHANNELS.DATA_CHOOSE_FOLDER),
  saveDataNow: () => ipcRenderer.invoke(IPC_CHANNELS.DATA_SYNC_NOW),
  fetchDataNow: () => ipcRenderer.invoke(IPC_CHANNELS.DATA_FETCH_NOW),
  openDataFolder: () => ipcRenderer.invoke(IPC_CHANNELS.DATA_OPEN_FOLDER),
  parsePriceCheck: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.PRICE_CHECK_PARSE, payload),
  runPriceCheck: payload =>
    ipcRenderer.invoke(IPC_CHANNELS.PRICE_CHECK_RUN, payload),
  readClipboardForPriceCheck: () =>
    ipcRenderer.invoke(IPC_CHANNELS.PRICE_CHECK_CLIPBOARD),
  hideOverlay: () => ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_HIDE),
  overlayReady: () => ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_READY),
  setOverlayCompareCount: count =>
    ipcRenderer.invoke(IPC_CHANNELS.OVERLAY_SET_COMPARE_COUNT, count),
  alertPopupReady: () => ipcRenderer.invoke(IPC_CHANNELS.ALERT_POPUP_READY),
  hideAlertPopup: () => ipcRenderer.invoke(IPC_CHANNELS.ALERT_POPUP_HIDE),
  setAlertPopupHover: hovered =>
    ipcRenderer.invoke(IPC_CHANNELS.ALERT_POPUP_HOVER, Boolean(hovered)),
  showMainWindow: () => ipcRenderer.invoke(IPC_CHANNELS.WINDOW_SHOW_MAIN),
  checkForUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_CHECK),
  downloadUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_DOWNLOAD),
  installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.UPDATE_INSTALL),

  onSocketState: cb => subscribe(IPC_CHANNELS.EVENT_SOCKET_STATE, cb),
  onResultsUpdate: cb => subscribe(IPC_CHANNELS.EVENT_RESULTS_UPDATE, cb),
  onNewListing: cb => subscribe(IPC_CHANNELS.EVENT_NEW_LISTING, cb),
  onDiagnosticLog: cb => subscribe(IPC_CHANNELS.EVENT_DIAGNOSTIC_LOG, cb),
  onRateLimit: cb => subscribe(IPC_CHANNELS.EVENT_RATE_LIMIT, cb),
  onError: cb => subscribe(IPC_CHANNELS.EVENT_ERROR, cb),
  onAuthUpdated: cb => subscribe(IPC_CHANNELS.EVENT_AUTH_UPDATED, cb),
  onDataSynced: cb => subscribe(IPC_CHANNELS.EVENT_DATA_SYNCED, cb),
  onPriceCheckTriggered: cb =>
    subscribe(IPC_CHANNELS.EVENT_PRICE_CHECK_TRIGGERED, cb),
  onAlertPopupShow: cb => subscribe(IPC_CHANNELS.EVENT_ALERT_POPUP_SHOW, cb),
  onUpdateStatus: cb => subscribe(IPC_CHANNELS.EVENT_UPDATE_STATUS, cb),
});
