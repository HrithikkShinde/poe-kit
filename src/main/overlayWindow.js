import { BrowserWindow, globalShortcut, screen } from "electron";
import { IPC_CHANNELS } from "../shared/constants.js";

const OVERLAY_WIDTH = 475;
const OVERLAY_HEIGHT = 630;
const COMPARE_CARD_WIDTH = 310;
const COMPARE_GAP = 8;
const MAX_COMPARE_COLUMNS = 3;

export const createOverlayController = ({ preloadPath, rendererHtmlPath }) => {
  let overlayWin = null;
  let rendererReady = false;
  let pendingPayload = null;
  let activeWorkArea = null;

  const escapeShortcutRegistered = () => globalShortcut.isRegistered("Escape");

  const registerEscapeShortcut = () => {
    if (escapeShortcutRegistered()) return;
    globalShortcut.register("Escape", () => hide());
  };

  const unregisterEscapeShortcut = () => {
    if (escapeShortcutRegistered()) {
      globalShortcut.unregister("Escape");
    }
  };

  const ensureWindow = () => {
    if (overlayWin && !overlayWin.isDestroyed()) return overlayWin;

    overlayWin = new BrowserWindow({
      width: OVERLAY_WIDTH,
      height: OVERLAY_HEIGHT,
      frame: false,
      transparent: true,
      resizable: true,
      skipTaskbar: true,
      show: false,
      alwaysOnTop: true,
      backgroundColor: "#00000000",
      webPreferences: {
        preload: preloadPath,
        nodeIntegration: false,
        contextIsolation: true,
        webviewTag: false,
      },
    });

    overlayWin.setAlwaysOnTop(true, "screen-saver");

    overlayWin.on("blur", () => {
      unregisterEscapeShortcut();
      if (overlayWin && !overlayWin.isDestroyed()) {
        overlayWin.hide();
      }
    });

    overlayWin.on("closed", () => {
      unregisterEscapeShortcut();
      overlayWin = null;
      rendererReady = false;
    });

    if (process.env.NODE_ENV === "development") {
      overlayWin.loadURL("http://localhost:5173/?mode=overlay");
    } else {
      overlayWin.loadFile(rendererHtmlPath, { query: { mode: "overlay" } });
    }

    return overlayWin;
  };

  const showAtCursor = (payload, cursorPt = null) => {
    const win = ensureWindow();
    const pt = cursorPt || screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(pt);
    const area = display.workArea;
    activeWorkArea = area;

    // Center the overlay in the active display's workArea, clamped inside bounds
    const centeredX = area.x + (area.width - OVERLAY_WIDTH) / 2;
    const centeredY = area.y + (area.height - OVERLAY_HEIGHT) / 2;
    const clampedX = Math.max(
      area.x,
      Math.min(centeredX, area.x + Math.max(0, area.width - OVERLAY_WIDTH))
    );
    const clampedY = Math.max(
      area.y,
      Math.min(centeredY, area.y + Math.max(0, area.height - OVERLAY_HEIGHT))
    );

    win.setBounds({
      x: Math.round(clampedX),
      y: Math.round(clampedY),
      width: OVERLAY_WIDTH,
      height: OVERLAY_HEIGHT,
    });
    win.setAlwaysOnTop(true, "screen-saver");
    win.show();
    win.focus();
    registerEscapeShortcut();

    if (rendererReady) {
      win.webContents.send(IPC_CHANNELS.EVENT_PRICE_CHECK_TRIGGERED, payload);
    } else {
      pendingPayload = payload;
    }
  };

  const setCompareCount = count => {
    if (!overlayWin || overlayWin.isDestroyed()) return null;
    const n = Math.max(0, Math.floor(Number(count) || 0));
    const area =
      activeWorkArea ||
      screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea;

    const visibleCols = Math.min(n, MAX_COMPARE_COLUMNS);
    const desiredWidth =
      visibleCols > 0
        ? OVERLAY_WIDTH + visibleCols * (COMPARE_CARD_WIDTH + COMPARE_GAP)
        : OVERLAY_WIDTH;
    const maxWidth = Math.max(OVERLAY_WIDTH, area.width - 24);
    const width = Math.min(desiredWidth, maxWidth);

    const centeredX = area.x + (area.width - width) / 2;
    const centeredY = area.y + (area.height - OVERLAY_HEIGHT) / 2;
    const clampedX = Math.max(
      area.x,
      Math.min(centeredX, area.x + Math.max(0, area.width - width))
    );
    const clampedY = Math.max(
      area.y,
      Math.min(centeredY, area.y + Math.max(0, area.height - OVERLAY_HEIGHT))
    );

    const bounds = {
      x: Math.round(clampedX),
      y: Math.round(clampedY),
      width: Math.round(width),
      height: OVERLAY_HEIGHT,
    };
    overlayWin.setBounds(bounds);
    return bounds;
  };

  const markRendererReady = () => {
    rendererReady = true;
    const payload = pendingPayload;
    pendingPayload = null;
    return payload;
  };

  const hide = () => {
    unregisterEscapeShortcut();
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.hide();
    }
  };

  const destroy = () => {
    unregisterEscapeShortcut();
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.destroy();
      overlayWin = null;
      rendererReady = false;
    }
  };

  return {
    ensureWindow,
    showAtCursor,
    setCompareCount,
    markRendererReady,
    hide,
    destroy,
  };
};
