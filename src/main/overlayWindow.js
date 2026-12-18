import { BrowserWindow, screen } from "electron";
import { IPC_CHANNELS } from "../shared/constants.js";

const OVERLAY_WIDTH = 475;
const OVERLAY_HEIGHT = 630;

export const createOverlayController = ({ preloadPath, rendererHtmlPath }) => {
  let overlayWin = null;
  let ready = false;
  let pendingPayload = null;

  const ensureWindow = () => {
    if (overlayWin && !overlayWin.isDestroyed()) return overlayWin;

    overlayWin = new BrowserWindow({
      width: OVERLAY_WIDTH,
      height: OVERLAY_HEIGHT,
      frame: false,
      resizable: true,
      skipTaskbar: true,
      show: false,
      alwaysOnTop: true,
      backgroundColor: "#111013",
      webPreferences: {
        preload: preloadPath,
        nodeIntegration: false,
        contextIsolation: true,
        webviewTag: false,
      },
    });

    overlayWin.setAlwaysOnTop(true, "screen-saver");

    overlayWin.on("blur", () => {
      if (overlayWin && !overlayWin.isDestroyed()) {
        overlayWin.hide();
      }
    });

    overlayWin.on("closed", () => {
      overlayWin = null;
      ready = false;
    });

    overlayWin.webContents.on("did-finish-load", () => {
      ready = true;
      if (pendingPayload) {
        overlayWin.webContents.send(
          IPC_CHANNELS.EVENT_PRICE_CHECK_TRIGGERED,
          pendingPayload
        );
        pendingPayload = null;
      }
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

    // Position slightly to the right of cursor, clamped inside screen bounds
    const desiredX = pt.x + 24;
    const desiredY = pt.y - 60;
    const clampedX = Math.max(
      area.x + 12,
      Math.min(desiredX, area.x + area.width - OVERLAY_WIDTH - 12)
    );
    const clampedY = Math.max(
      area.y + 12,
      Math.min(desiredY, area.y + area.height - OVERLAY_HEIGHT - 12)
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

    if (ready) {
      win.webContents.send(IPC_CHANNELS.EVENT_PRICE_CHECK_TRIGGERED, payload);
    } else {
      pendingPayload = payload;
    }
  };

  const hide = () => {
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.hide();
    }
  };

  const destroy = () => {
    if (overlayWin && !overlayWin.isDestroyed()) {
      overlayWin.destroy();
      overlayWin = null;
    }
  };

  return { ensureWindow, showAtCursor, hide, destroy };
};
