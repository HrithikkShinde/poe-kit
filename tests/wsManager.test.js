import { describe, it, expect, vi } from "vitest";
import { EventEmitter } from "events";
import { createWsManager } from "../src/main/wsManager.js";

class FakeWebSocket extends EventEmitter {
  static OPEN = 1;
  static CONNECTING = 0;
  static CLOSED = 3;

  constructor(url, options) {
    super();
    this.url = url;
    this.options = options;
    this.readyState = FakeWebSocket.CONNECTING;
  }

  close() {
    this.readyState = FakeWebSocket.CLOSED;
    this.emit("close");
  }

  terminate() {
    this.readyState = FakeWebSocket.CLOSED;
    this.emit("close");
  }
}

describe("wsManager", () => {
  const makeMemoryStore = (initial = {}) => {
    const data = { ...initial };
    return {
      get: (k, def) => (k in data ? data[k] : def),
      set: (k, v) => {
        data[k] = v;
      },
    };
  };

  it("connects, chunks >10 incoming IDs, and emits parsed results", async () => {
    const createdSockets = [];
    const WebSocketCtor = function (url, opts) {
      const ws = new FakeWebSocket(url, opts);
      createdSockets.push(ws);
      return ws;
    };
    WebSocketCtor.OPEN = 1;
    WebSocketCtor.CONNECTING = 0;
    WebSocketCtor.CLOSED = 3;

    const store = makeMemoryStore({
      poeSessionId: "sess1",
      wsConnections: [
        {
          id: "s1",
          name: "Ingenuity",
          searchUrl: "https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE",
        },
      ],
      results: [],
      resultsLimit: 100,
      copyWhisper: true,
      scheduleResults: false,
    });

    const fetchedBatches = [];
    const poeApi = {
      buildHeaders: () => ({ Cookie: "POESESSID=sess1" }),
      fetchItemDetails: vi.fn(async (ids, game, searchId) => {
        fetchedBatches.push({ ids, game, searchId });
        return ids.map(id => ({
          id,
          listing: {
            whisper: `@Seller buy ${id}`,
            price: { amount: 1, currency: "divine" },
            account: { lastCharacterName: "Seller" },
          },
          item: { name: "Ingenuity", typeLine: "Utility Belt", icon: "" },
        }));
      }),
    };

    const emittedResults = [];
    const copied = [];
    const manager = createWsManager({
      store,
      poeApi,
      WebSocketCtor,
      connectDelayMs: 0,
      onSocketState: vi.fn(),
      onResultsUpdate: results => emittedResults.push(results),
      onError: vi.fn(),
      onNotify: vi.fn(),
      onCopy: text => copied.push(text),
    });

    manager.loadFromStore();
    expect(manager.getPublicSockets()[0].paused).toBe(true);
    expect(manager.getPublicSockets()[0].status).toBe("paused");
    manager.togglePause("s1");
    await manager.connect("s1");

    expect(createdSockets).toHaveLength(1);
    expect(createdSockets[0].url).toBe(
      "wss://www.pathofexile.com/api/trade2/live/poe2/Standard/OQMzdqQUE"
    );

    createdSockets[0].readyState = FakeWebSocket.OPEN;
    createdSockets[0].emit("open");

    const twelveIds = Array.from({ length: 12 }, (_, i) => `item${i}`);
    createdSockets[0].emit("message", JSON.stringify({ new: twelveIds }));

    await new Promise(r => setTimeout(r, 20));

    expect(fetchedBatches).toHaveLength(2);
    expect(fetchedBatches[0].ids).toHaveLength(10);
    expect(fetchedBatches[1].ids).toHaveLength(2);
    expect(fetchedBatches[0].game).toBe("poe2");
    expect(fetchedBatches[0].searchId).toBe("OQMzdqQUE");
    expect(emittedResults.length).toBeGreaterThan(0);
    expect(copied.length).toBe(12);
  });

  it("handles clean close without crashing when ws.error is undefined and stops on 403", async () => {
    const createdSockets = [];
    const WebSocketCtor = function (url, opts) {
      const ws = new FakeWebSocket(url, opts);
      createdSockets.push(ws);
      return ws;
    };
    WebSocketCtor.OPEN = 1;
    WebSocketCtor.CONNECTING = 0;
    WebSocketCtor.CLOSED = 3;

    const store = makeMemoryStore({
      poeSessionId: "sess1",
      wsConnections: [
        {
          id: "s1",
          name: "Tabula",
          searchUrl: "https://www.pathofexile.com/trade/search/Standard/NK6Ec5",
        },
      ],
    });

    const errors = [];
    const manager = createWsManager({
      store,
      poeApi: {
        buildHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        fetchItemDetails: vi.fn(),
      },
      WebSocketCtor,
      connectDelayMs: 0,
      reconnectDelayMs: 10,
      onSocketState: vi.fn(),
      onResultsUpdate: vi.fn(),
      onError: msg => errors.push(msg),
      onNotify: vi.fn(),
      onCopy: vi.fn(),
    });

    manager.loadFromStore();
    expect(manager.getPublicSockets()[0].paused).toBe(true);
    expect(manager.getPublicSockets()[0].status).toBe("paused");
    manager.togglePause("s1");
    await manager.connect("s1");

    // Clean close without error must not throw
    expect(() => createdSockets[0].emit("close")).not.toThrow();

    // 403 error should report and NOT reconnect
    createdSockets[0].emit("error", new Error("Unexpected server response: 403"));
    expect(errors.some(e => e.includes("403"))).toBe(true);
  });

  it("captures close code/reason, applies exponential backoff, supports pause/resume, and emits diagnostics + in-app listing", async () => {
    vi.useFakeTimers();
    const createdSockets = [];
    const WebSocketCtor = function (url, opts) {
      const ws = new FakeWebSocket(url, opts);
      createdSockets.push(ws);
      return ws;
    };
    WebSocketCtor.OPEN = 1;
    WebSocketCtor.CONNECTING = 0;
    WebSocketCtor.CLOSED = 3;

    const store = makeMemoryStore({
      poeSessionId: "sess1",
      wsConnections: [
        {
          id: "s1",
          name: "Headhunter",
          searchUrl: "https://www.pathofexile.com/trade/search/Standard/NK6Ec5",
        },
      ],
      results: [],
      windowsNotifications: false,
      inAppNotifications: true,
    });

    const states = [];
    const logs = [];
    const newListings = [];
    const osNotifies = [];

    const manager = createWsManager({
      store,
      poeApi: {
        buildHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        fetchItemDetails: vi.fn(async () => [
          {
            id: "hh1",
            listing: {
              whisper: "@Seller buy HH",
              price: { amount: 50, currency: "divine" },
              account: { lastCharacterName: "Seller" },
            },
            item: { name: "Headhunter", typeLine: "Leather Belt", icon: "" },
          },
        ]),
      },
      WebSocketCtor,
      connectDelayMs: 0,
      reconnectDelayMs: 1000,
      onSocketState: s => states.push(s),
      onResultsUpdate: vi.fn(),
      onNewListing: item => newListings.push(item),
      onDiagnosticLog: entry => logs.push(entry),
      onError: vi.fn(),
      onNotify: n => osNotifies.push(n),
      onCopy: vi.fn(),
    });

    manager.loadFromStore();
    expect(manager.getPublicSockets()[0].paused).toBe(true);
    expect(manager.getPublicSockets()[0].status).toBe("paused");
    manager.togglePause("s1");
    await manager.connect("s1");

    // Simulate GGG dropping socket with code 1008 and reason
    createdSockets[0].emit("close", 1008, Buffer.from("Too many connections"));

    const afterFirstClose = manager.getPublicSockets()[0];
    expect(afterFirstClose.status).toBe("retrying");
    expect(afterFirstClose.retryCount).toBe(1);
    expect(afterFirstClose.lastCloseCode).toBe(1008);
    expect(afterFirstClose.lastCloseReason).toBe("Too many connections");
    expect(afterFirstClose.nextRetryInMs).toBe(1000);
    expect(logs.some(l => l.message.includes("1008"))).toBe(true);

    // Advance 1s -> reconnect #1 fires, then drop again -> backoff doubles to 2000ms
    await vi.advanceTimersByTimeAsync(1050);
    expect(createdSockets).toHaveLength(2);

    createdSockets[1].emit("close", 1006, Buffer.from(""));
    const afterSecondClose = manager.getPublicSockets()[0];
    expect(afterSecondClose.retryCount).toBe(2);
    expect(afterSecondClose.nextRetryInMs).toBe(2000);

    // Pause stops retries
    manager.togglePause("s1");
    expect(manager.getPublicSockets()[0].paused).toBe(true);
    expect(manager.getPublicSockets()[0].status).toBe("paused");
    await vi.advanceTimersByTimeAsync(5000);
    expect(createdSockets).toHaveLength(2);

    // Resume reconnects and emits in-app listing without OS notification
    manager.togglePause("s1");
    await vi.advanceTimersByTimeAsync(10);
    expect(createdSockets).toHaveLength(3);
    createdSockets[2].readyState = FakeWebSocket.OPEN;
    createdSockets[2].emit("open");
    createdSockets[2].emit("message", JSON.stringify({ new: ["hh1"] }));
    await vi.advanceTimersByTimeAsync(20);

    expect(newListings).toHaveLength(1);
    expect(newListings[0].itemTitle).toBe("Headhunter Leather Belt");
    expect(osNotifies).toHaveLength(0);

    vi.useRealTimers();
  });

  it("resolves stateless H4sI PoE 2 search URLs via resolveSearchId before connecting WS", async () => {
    const createdSockets = [];
    const WebSocketCtor = function (url, opts) {
      const ws = new FakeWebSocket(url, opts);
      createdSockets.push(ws);
      return ws;
    };
    WebSocketCtor.OPEN = 1;
    WebSocketCtor.CONNECTING = 0;
    WebSocketCtor.CLOSED = 3;

    const h4siUrl =
      "https://www.pathofexile.com/trade2/search/poe2/Conquerors%20of%20Wraeclast/H4sIAAAAAAAACjWLTQqAIBBGrxLf2hO47AztwsVkEwmi4oyLEO8eBm3fT4coaRPYjlw05AQLYd8qHZExDPQpDIu1Mvl72SZWmG8T2L3_AaUTBleIynUKN9x4AZqJSmleAAAA";

    const store = makeMemoryStore({
      poeSessionId: "sess1",
      wsConnections: [{ id: "s1", name: "Breach", searchUrl: h4siUrl }],
      results: [],
    });

    const resolveSearchId = vi.fn(async () => "ShortResolved77");
    const fetchItemDetails = vi.fn(async () => []);

    const manager = createWsManager({
      store,
      poeApi: {
        buildHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        resolveSearchId,
        fetchItemDetails,
      },
      WebSocketCtor,
      connectDelayMs: 0,
    });

    manager.loadFromStore();
    expect(manager.getPublicSockets()[0].paused).toBe(true);
    expect(manager.getPublicSockets()[0].status).toBe("paused");
    manager.togglePause("s1");
    await manager.connect("s1");

    expect(resolveSearchId).toHaveBeenCalledWith(
      "poe2",
      "Conquerors of Wraeclast",
      {
        status: { option: "securable" },
        type: "Breach Tablet",
        stats: [{ type: "and", filters: [] }],
      }
    );
    expect(createdSockets).toHaveLength(1);
    expect(createdSockets[0].url).toBe(
      "wss://www.pathofexile.com/api/trade2/live/poe2/Conquerors%20of%20Wraeclast/ShortResolved77"
    );

    createdSockets[0].emit("message", JSON.stringify({ new: ["abc1"] }));
    await new Promise(r => setTimeout(r, 10));
    expect(fetchItemDetails).toHaveBeenCalledWith(
      ["abc1"],
      "poe2",
      "ShortResolved77"
    );

    // Also handles GGG 2026 PoE 2 single JWT string payload: {"result": "eyJ..."}
    createdSockets[0].emit(
      "message",
      JSON.stringify({ result: "eyJ0eXAiOiJKV1QiLCJhbGciOiJFUzI1NiJ9.payload.sig" })
    );
    await new Promise(r => setTimeout(r, 10));
    expect(fetchItemDetails).toHaveBeenCalledWith(
      ["eyJ0eXAiOiJKV1QiLCJhbGciOiJFUzI1NiJ9.payload.sig"],
      "poe2",
      "ShortResolved77"
    );
  });

  it("deduplicates repeated itemHash within window, tracks hitCount, and supports renameSearch", async () => {
    const createdSockets = [];
    const WebSocketCtor = function (url, opts) {
      const ws = new FakeWebSocket(url, opts);
      createdSockets.push(ws);
      return ws;
    };
    WebSocketCtor.OPEN = 1;
    WebSocketCtor.CONNECTING = 0;
    WebSocketCtor.CLOSED = 3;

    const store = makeMemoryStore({
      poeSessionId: "sess1",
      wsConnections: [
        {
          id: "s1",
          name: "Old Name",
          searchUrl: "https://www.pathofexile.com/trade/search/Standard/NK6Ec5",
        },
      ],
      results: [],
    });

    const listings = [];
    const manager = createWsManager({
      store,
      poeApi: {
        buildWsHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        buildHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        fetchItemDetails: vi.fn(async () => [
          {
            id: "dup_hash_1",
            listing: {
              whisper: "@S buy",
              price: { amount: 1, currency: "divine" },
              account: { name: "S" },
            },
            item: { name: "Mageblood", typeLine: "Heavy Belt", icon: "" },
          },
        ]),
      },
      WebSocketCtor,
      connectDelayMs: 0,
      onNewListing: item => listings.push(item),
    });

    manager.loadFromStore();
    manager.renameSearch("s1", "Renamed Search");
    expect(manager.getPublicSockets()[0].name).toBe("Renamed Search");

    manager.togglePause("s1");
    await manager.connect("s1");
    createdSockets[0].emit("message", JSON.stringify({ new: ["id1"] }));
    await new Promise(r => setTimeout(r, 15));
    createdSockets[0].emit("message", JSON.stringify({ new: ["id1"] }));
    await new Promise(r => setTimeout(r, 15));

    expect(listings).toHaveLength(1);
    expect(manager.getPublicSockets()[0].hitCount).toBe(1);

    manager.setGamePaused("poe1", true);
    expect(manager.getPublicSockets()[0].paused).toBe(true);
    manager.setGamePaused("poe1", false);
    expect(manager.getPublicSockets()[0].paused).toBe(false);
  });

  it("keeps quiet idle live sockets open past 60s without terminating them", async () => {
    vi.useFakeTimers();
    const createdSockets = [];
    const WebSocketCtor = function (url, opts) {
      const ws = new FakeWebSocket(url, opts);
      createdSockets.push(ws);
      return ws;
    };
    WebSocketCtor.OPEN = 1;
    WebSocketCtor.CONNECTING = 0;
    WebSocketCtor.CLOSED = 3;

    const store = makeMemoryStore({
      poeSessionId: "sess1",
      wsConnections: [
        {
          id: "s1",
          name: "Quiet Ring Search",
          searchUrl: "https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE",
        },
      ],
    });

    const manager = createWsManager({
      store,
      poeApi: {
        buildWsHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        buildHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        fetchItemDetails: vi.fn(async () => []),
      },
      WebSocketCtor,
      connectDelayMs: 0,
    });

    manager.loadFromStore();
    expect(manager.getPublicSockets()[0].paused).toBe(true);
    expect(manager.getPublicSockets()[0].status).toBe("paused");
    manager.togglePause("s1");
    await manager.connect("s1");
    createdSockets[0].readyState = FakeWebSocket.OPEN;
    createdSockets[0].emit("open");

    // Advance 90 seconds with no server pings or hits — must stay Live!
    await vi.advanceTimersByTimeAsync(90000);

    expect(createdSockets[0].readyState).toBe(FakeWebSocket.OPEN);
    expect(manager.getPublicSockets()[0].status).toBe("live");

    vi.useRealTimers();
  });

  it("never auto-connects WebSockets when adding with autoConnect: false or calling reconnectAll on paused searches", () => {
    const createdSockets = [];
    const WebSocketCtor = function (url, opts) {
      const ws = new FakeWebSocket(url, opts);
      createdSockets.push(ws);
      return ws;
    };
    WebSocketCtor.OPEN = 1;
    WebSocketCtor.CONNECTING = 0;
    WebSocketCtor.CLOSED = 3;

    const store = makeMemoryStore({
      poeSessionId: "sess1",
      wsConnections: [
        {
          id: "saved1",
          name: "Saved Search",
          searchUrl: "https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE",
        },
      ],
    });

    const manager = createWsManager({
      store,
      poeApi: {
        buildWsHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        buildHeaders: () => ({ Cookie: "POESESSID=sess1" }),
        fetchItemDetails: vi.fn(async () => []),
      },
      WebSocketCtor,
      connectDelayMs: 0,
    });

    manager.loadFromStore();
    manager.addSearch(
      {
        id: "synced1",
        name: "Synced Search",
        searchUrl: "https://www.pathofexile.com/trade/search/Standard/NK6Ec5",
      },
      { autoConnect: false }
    );
    manager.reconnectAll();

    const sockets = manager.getPublicSockets();
    expect(sockets).toHaveLength(2);
    expect(sockets.every(s => s.paused === true && s.status === "paused")).toBe(true);
    expect(createdSockets).toHaveLength(0);
  });
});
