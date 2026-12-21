import { describe, it, expect, vi, beforeEach } from "vitest";

const { browserWindowCalls, screenMock } = vi.hoisted(() => ({
  browserWindowCalls: [],
  screenMock: {
    getPrimaryDisplay: () => ({
      workArea: { x: 0, y: 0, width: 1920, height: 1080 },
    }),
  },
}));

vi.mock("electron", () => {
  class BrowserWindow {
    constructor(options) {
      this.options = options;
      this.handlers = {};
      this.webContents = { send: vi.fn() };
      browserWindowCalls.push(this);
    }
    isDestroyed() {
      return false;
    }
    setAlwaysOnTop() {}
    setBounds() {}
    loadURL() {}
    loadFile() {}
    show() {}
  showInactive = vi.fn();
  hide = vi.fn();
    destroy() {}
    isVisible() {
      return true;
    }
    on(event, cb) {
      this.handlers[event] = cb;
    }
  }
  return { BrowserWindow, screen: screenMock };
});

const { createAlertPopupController } = await import("../src/main/alertPopupWindow.js");

describe("createAlertPopupWindow controller", () => {
  beforeEach(() => {
    browserWindowCalls.length = 0;
  });

  it("constructs the window with focusable: true so buttons receive clicks", () => {
    const controller = createAlertPopupController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAlert({ id: 1, searchName: "Mirror" });
    expect(browserWindowCalls).toHaveLength(1);
    expect(browserWindowCalls[0].options.focusable).toBe(true);
  });

  it("shows without stealing focus via showInactive", () => {
    const controller = createAlertPopupController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAlert({ id: 2 });
    const win = browserWindowCalls[0];
    expect(win.showInactive).toHaveBeenCalledTimes(1);
  });

  it("reuses a single window across alerts", () => {
    const controller = createAlertPopupController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAlert({ id: 3 });
    controller.showAlert({ id: 4 });
    expect(browserWindowCalls.length).toBe(1);
  });
});