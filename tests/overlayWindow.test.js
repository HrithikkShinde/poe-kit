import { describe, it, expect, vi, beforeEach } from "vitest";

const { browserWindowCalls, screenMock, globalShortcutMock } = vi.hoisted(() => ({
  browserWindowCalls: [],
  screenMock: {
    getCursorScreenPoint: () => ({ x: 100, y: 100 }),
    getDisplayNearestPoint: () => ({
      workArea: { x: 0, y: 0, width: 1920, height: 1080 },
    }),
  },
  globalShortcutMock: {
    registered: new Set(),
    register: vi.fn((accelerator, fn) => {
      globalShortcutMock.registered.add(accelerator);
      globalShortcutMock.callback = fn;
      return true;
    }),
    unregister: vi.fn((accelerator) => {
      const had = globalShortcutMock.registered.has(accelerator);
      globalShortcutMock.registered.delete(accelerator);
      if (had) globalShortcutMock.callback = undefined;
      return had;
    }),
    isRegistered: vi.fn((accelerator) =>
      globalShortcutMock.registered.has(accelerator)
    ),
  },
}));

vi.mock("electron", () => {
  class BrowserWindow {
    constructor(options) {
      this.options = options;
      this.handlers = {};
      this.webContents = { send: vi.fn() };
      this.hide = vi.fn();
      this.destroy = vi.fn();
      this.show = vi.fn();
      this.focus = vi.fn();
      this.setAlwaysOnTop = vi.fn();
      this.setBounds = vi.fn();
      this.loadURL = vi.fn();
      this.loadFile = vi.fn();
      this.destroyed = false;
      browserWindowCalls.push(this);
    }
    isDestroyed() {
      return this.destroyed;
    }
    on(event, cb) {
      this.handlers[event] = cb;
    }
  }
  return { BrowserWindow, globalShortcut: globalShortcutMock, screen: screenMock };
});

const { createOverlayController } = await import("../src/main/overlayWindow.js");

describe("createOverlayController Escape shortcut", () => {
  beforeEach(() => {
    browserWindowCalls.length = 0;
    globalShortcutMock.registered.clear();
    globalShortcutMock.callback = undefined;
    globalShortcutMock.register.mockClear();
    globalShortcutMock.unregister.mockClear();
  });

  it("registers Escape when the overlay is shown", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAtCursor({ id: 1 });
    expect(globalShortcutMock.register).toHaveBeenCalledWith("Escape", expect.any(Function));
    expect(globalShortcutMock.registered.has("Escape")).toBe(true);
  });

  it("does not re-register Escape on repeated shows", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAtCursor({ id: 2 });
    controller.showAtCursor({ id: 3 });
    expect(globalShortcutMock.register).toHaveBeenCalledTimes(1);
  });

  it("unregisters Escape on hide()", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAtCursor({ id: 4 });
    controller.hide();
    expect(globalShortcutMock.unregister).toHaveBeenCalledWith("Escape");
    expect(globalShortcutMock.registered.has("Escape")).toBe(false);
  });

  it("unregisters Escape when the window blurs", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAtCursor({ id: 5 });
    browserWindowCalls[0].handlers.blur();
    expect(globalShortcutMock.registered.has("Escape")).toBe(false);
  });

  it("unregisters Escape when the window is closed", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAtCursor({ id: 6 });
    browserWindowCalls[0].handlers.closed();
    expect(globalShortcutMock.registered.has("Escape")).toBe(false);
  });

  it("unregisters Escape on destroy()", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAtCursor({ id: 7 });
    controller.destroy();
    expect(globalShortcutMock.registered.has("Escape")).toBe(false);
  });

  it("Escape callback hides the overlay", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAtCursor({ id: 8 });
    globalShortcutMock.callback();
    expect(browserWindowCalls[0].hide).toHaveBeenCalled();
    expect(globalShortcutMock.registered.has("Escape")).toBe(false);
  });

  it("centers the overlay window in the active display workArea regardless of cursor position", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    // Cursor near bottom-right corner on 1920x1080 workArea
    controller.showAtCursor({ id: 9 }, { x: 1850, y: 1020 });
    expect(browserWindowCalls[0].setBounds).toHaveBeenCalledWith({
      x: Math.round((1920 - 475) / 2),
      y: Math.round((1080 - 630) / 2),
      width: 475,
      height: 630,
    });
  });

  it("centers the overlay window on a secondary offset display workArea", () => {
    const originalGetDisplay = screenMock.getDisplayNearestPoint;
    screenMock.getDisplayNearestPoint = () => ({
      workArea: { x: 1920, y: 40, width: 2560, height: 1400 },
    });
    try {
      const controller = createOverlayController({
        preloadPath: "preload.js",
        rendererHtmlPath: "index.html",
      });
      controller.showAtCursor({ id: 10 }, { x: 2000, y: 100 });
      expect(browserWindowCalls[0].setBounds).toHaveBeenCalledWith({
        x: Math.round(1920 + (2560 - 475) / 2),
        y: Math.round(40 + (1400 - 630) / 2),
        width: 475,
        height: 630,
      });
    } finally {
      screenMock.getDisplayNearestPoint = originalGetDisplay;
    }
  });

  it("widens overlay window when compare cards open and shrinks back when closed", () => {
    const controller = createOverlayController({
      preloadPath: "preload.js",
      rendererHtmlPath: "index.html",
    });
    controller.showAtCursor({ id: 11 }, { x: 500, y: 500 });

    const widened1 = controller.setCompareCount(1);
    expect(widened1.width).toBeGreaterThan(475);
    expect(widened1.width).toBeLessThanOrEqual(1920 - 24);
    expect(widened1.x).toBeGreaterThanOrEqual(0);

    const widened2 = controller.setCompareCount(2);
    expect(widened2.width).toBeGreaterThan(widened1.width);
    expect(widened2.width).toBeLessThanOrEqual(1920 - 24);

    const shrunk = controller.setCompareCount(0);
    expect(shrunk.width).toBe(475);
    expect(shrunk.x).toBe(Math.round((1920 - 475) / 2));
  });
});