import { BrowserWindow, screen } from "electron";
import { IPC_CHANNELS } from "../shared/constants.js";

const ALERT_WIDTH = 396;
const ALERT_HEIGHT = 278;
const AUTO_HIDE_MS = 10000;

export const createAlertPopupController = ({ preloadPath, rendererHtmlPath }) => {
  let alertWin = null;
  let rendererReady = false;
  let pendingItem = null;
  let hideTimer = null;
  let isHovered = false;

  const positionBottomRight = win => {
    const primary = screen.getPrimaryDisplay();
    const area = primary.workArea;
    const x = Math.round(area.x + area.width - ALERT_WIDTH - 16);
    const y = Math.round(area.y + area.height - ALERT_HEIGHT - 16);
    win.setBounds({ x, y, width: ALERT_WIDTH, height: ALERT_HEIGHT });
  };

  const ensureWindow = () => {
    if (alertWin && !alertWin.isDestroyed()) return alertWin;

    alertWin = new BrowserWindow({
      width: ALERT_WIDTH,
      height: ALERT_HEIGHT,
      frame: false,
      resizable: false,
      movable: false,
      minimizable: false,
      maximizable: false,
      skipTaskbar: true,
      focusable: false,
      show: false,
      alwaysOnTop: true,
      backgroundColor: "#111014",
      webPreferences: {
        preload: preloadPath,
        nodeIntegration: false,
        contextIsolation: true,
        webviewTag: false,
        backgroundThrottling: false,
      },
    });

    alertWin.setAlwaysOnTop(true, "screen-saver");
    positionBottomRight(alertWin);

    alertWin.on("closed", () => {
      alertWin = null;
      rendererReady = false;
    });

    if (process.env.NODE_ENV === "development") {
      alertWin.loadURL("http://localhost:5173/?mode=alert");
    } else {
      alertWin.loadFile(rendererHtmlPath, { query: { mode: "alert" } });
    }

    return alertWin;
  };

  const clearAutoHide = () => {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  };

  const scheduleAutoHide = () => {
    clearAutoHide();
    if (isHovered) return;
    hideTimer = setTimeout(() => {
      if (!isHovered && alertWin && !alertWin.isDestroyed()) {
        alertWin.hide();
      }
    }, AUTO_HIDE_MS);
  };

  const setHovered = hovered => {
    isHovered = Boolean(hovered);
    if (isHovered) {
      clearAutoHide();
    } else if (alertWin && !alertWin.isDestroyed() && alertWin.isVisible()) {
      scheduleAutoHide();
    }
  };

  const showAlert = item => {
    if (!item) return;
    const win = ensureWindow();
    positionBottomRight(win);
    win.setAlwaysOnTop(true, "screen-saver");
    win.showInactive();
    scheduleAutoHide();

    if (rendererReady) {
      win.webContents.send(IPC_CHANNELS.EVENT_ALERT_POPUP_SHOW, item);
    } else {
      pendingItem = item;
    }
  };

  const markReady = () => {
    rendererReady = true;
    const item = pendingItem;
    pendingItem = null;
    return item;
  };

  const hide = () => {
    isHovered = false;
    clearAutoHide();
    if (alertWin && !alertWin.isDestroyed()) {
      alertWin.hide();
    }
  };

  const destroy = () => {
    isHovered = false;
    clearAutoHide();
    if (alertWin && !alertWin.isDestroyed()) {
      alertWin.destroy();
      alertWin = null;
      rendererReady = false;
    }
  };

  return { ensureWindow, showAlert, markReady, setHovered, hide, destroy };
};
