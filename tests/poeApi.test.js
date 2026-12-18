import { describe, it, expect, vi } from "vitest";
import { createPoeApi } from "../src/main/poeApi.js";

describe("poeApi", () => {
  const makeConfig = (overrides = {}) => ({
    get: key => {
      const defaults = {
        poeSessionId: "sess123",
        cfClearance: "cf456",
        userAgent: "CustomUA/1.0",
        contactEmail: "dev@example.com",
        ...overrides,
      };
      return defaults[key];
    },
  });

  it("builds cookie and user-agent headers including cf_clearance and clean WS headers", () => {
    const api = createPoeApi({ store: makeConfig(), fetchImpl: vi.fn() });
    const headers = api.buildHeaders();
    expect(headers.Cookie).toBe("POESESSID=sess123; cf_clearance=cf456");
    expect(headers["User-Agent"]).toBe("CustomUA/1.0");
    expect(headers.Origin).toBe("https://www.pathofexile.com");

    const wsHeaders = api.buildWsHeaders();
    expect(wsHeaders.Cookie).toBe("POESESSID=sess123; cf_clearance=cf456");
    expect(wsHeaders["Content-Type"]).toBeUndefined();
    expect(wsHeaders["X-Requested-With"]).toBeUndefined();
  });

  it("fetches PoE 2 items with query and realm=poe2", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ result: [{ id: "abc" }] }),
    });

    const api = createPoeApi({ store: makeConfig(), fetchImpl });
    const items = await api.fetchItemDetails(["abc", "def"], "poe2", "Q123");

    expect(items).toEqual([{ id: "abc" }]);
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://www.pathofexile.com/api/trade2/fetch/abc,def?query=Q123&realm=poe2",
      expect.objectContaining({ headers: expect.any(Object) })
    );
  });

  it("sends direct whisper / hideout token POST request", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ success: true }),
    });

    const api = createPoeApi({ store: makeConfig(), fetchImpl });
    const res = await api.sendTradeToken("poe2", "tok_999");

    expect(res).toEqual({ success: true });
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://www.pathofexile.com/api/trade2/whisper",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ token: "tok_999" }),
      })
    );
  });

  it("throws descriptive auth error on 403 Cloudflare/session block", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: false,
      status: 403,
      headers: { get: () => null },
      text: async () => "Forbidden",
    });

    const api = createPoeApi({ store: makeConfig(), fetchImpl });
    await expect(api.fetchItemDetails(["abc"], "poe1", "Q1")).rejects.toThrow(
      /403/
    );
  });

  it("resolves stateless query via POST /api/trade2/search/poe2/{league}", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({ id: "ShortId99", result: [], total: 0 }),
    });

    const api = createPoeApi({ store: makeConfig(), fetchImpl });
    const id = await api.resolveSearchId("poe2", "Conquerors of Wraeclast", {
      type: "Breach Tablet",
    });

    expect(id).toBe("ShortId99");
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://www.pathofexile.com/api/trade2/search/poe2/Conquerors%20of%20Wraeclast",
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({
          query: { type: "Breach Tablet" },
          sort: { price: "asc" },
        }),
      })
    );
  });

  it("fetches and caches static currency icon map per game", async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      headers: { get: () => null },
      json: async () => ({
        result: [
          {
            id: "Currency",
            entries: [
              { id: "exalted", text: "Exalted Orb", image: "/gen/image/ex.png" },
            ],
          },
        ],
      }),
    });

    const api = createPoeApi({ store: makeConfig(), fetchImpl });
    const map1 = await api.fetchCurrencyMap("poe2");
    const map2 = await api.fetchCurrencyMap("poe2");

    expect(map1.exalted).toEqual({
      text: "Exalted Orb",
      image: "https://web.poecdn.com/gen/image/ex.png",
    });
    expect(map2).toBe(map1);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});
