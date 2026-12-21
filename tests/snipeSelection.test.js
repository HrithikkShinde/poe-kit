import { describe, it, expect, vi } from "vitest";

vi.mock("electron", () => {
  const noop = () => {};
  return {
    app: {
      getPath: () => "",
      setAppUserModelId: noop,
      on: noop,
      quit: noop,
      requestSingleInstanceLock: () => true,
      whenReady: () => new Promise(() => {}),
    },
    BrowserWindow: { removeAllListeners: noop },
    clipboard: {},
    dialog: {},
    globalShortcut: { register: noop, unregister: noop, isRegistered: () => false },
    ipcMain: { handle: noop, on: noop },
    Menu: { buildFromTemplate: () => ({}) },
    nativeImage: { createFromBuffer: () => ({}) },
    Notification: class {},
    session: { defaultSession: {} },
    shell: { openExternal: noop },
    Tray: class {},
  };
});

vi.mock("../src/main/currencyRates.js", () => ({
  createCurrencyRateService: () => ({}),
}));

const { findSnipeCandidate } = await import("../src/main/main.js");

describe("findSnipeCandidate", () => {
  const now = 1_000_000;

  it("returns null for empty or non-array results", () => {
    expect(findSnipeCandidate([], new Set(), now)).toBeNull();
    expect(findSnipeCandidate(null, new Set(), now)).toBeNull();
  });

  it("picks the newest fresh listing with a hideout token", () => {
    const results = [
      { hideoutToken: "tok1", hideoutTokenExpiresAt: now + 1000 },
      { hideoutToken: "tok2", hideoutTokenExpiresAt: now + 2000 },
    ];
    expect(findSnipeCandidate(results, new Set(), now).hideoutToken).toBe("tok1");
  });

  it("skips tokens already in usedSnipeIds", () => {
    const results = [
      { hideoutToken: "tok1" },
      { hideoutToken: "tok2" },
    ];
    const used = new Set(["tok1"]);
    expect(findSnipeCandidate(results, used, now).hideoutToken).toBe("tok2");
  });

  it("skips expired hideout tokens", () => {
    const results = [
      { hideoutToken: "tok1", hideoutTokenExpiresAt: now - 1 },
      { hideoutToken: "tok2", hideoutTokenExpiresAt: now + 1 },
    ];
    expect(findSnipeCandidate(results, new Set(), now).hideoutToken).toBe("tok2");
  });

  it("treats missing expiry as never expired", () => {
    const results = [{ whisperToken: "wtok" }];
    expect(findSnipeCandidate(results, new Set(), now).whisperToken).toBe("wtok");
  });

  it("returns null when everything is used or expired", () => {
    const results = [
      { hideoutToken: "tok1" },
      { hideoutToken: "tok2", hideoutTokenExpiresAt: now - 5 },
    ];
    expect(findSnipeCandidate(results, new Set(["tok1"]), now)).toBeNull();
  });
});