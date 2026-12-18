import { describe, it, expect } from "vitest";
import {
  parseTradeUrl,
  getWebSocketUri,
  getFetchUrl,
  getSearchUrl,
  getWhisperUrl,
  isStatelessSearchId,
  replaceLeagueInUrl,
  isValidTradeUrl,
} from "../src/shared/tradeUrl.js";

describe("tradeUrl", () => {
  describe("parseTradeUrl", () => {
    it("parses PoE 1 standard URLs with and without /live and trailing slash", () => {
      const urls = [
        "https://www.pathofexile.com/trade/search/Standard/NK6Ec5/live/",
        "https://www.pathofexile.com/trade/search/Standard/NK6Ec5/live",
        "https://www.pathofexile.com/trade/search/Standard/NK6Ec5/",
        "https://www.pathofexile.com/trade/search/Standard/NK6Ec5",
        "https://pathofexile.com/trade/search/Standard/NK6Ec5?foo=bar",
      ];

      for (const url of urls) {
        expect(parseTradeUrl(url)).toEqual({
          game: "poe1",
          league: "Standard",
          searchId: "NK6Ec5",
        });
      }
    });

    it("parses PoE 1 URLs with URL-encoded spaces and special characters in league", () => {
      expect(
        parseTradeUrl(
          "https://www.pathofexile.com/trade/search/Hardcore%20Settlers/abc123"
        )
      ).toEqual({
        game: "poe1",
        league: "Hardcore%20Settlers",
        searchId: "abc123",
      });

      expect(
        parseTradeUrl(
          "https://www.pathofexile.com/trade/search/SSF%20Necro-Settlers/XYZ99"
        )
      ).toEqual({
        game: "poe1",
        league: "SSF%20Necro-Settlers",
        searchId: "XYZ99",
      });
    });

    it("parses PoE 2 URLs on pathofexile.com/trade2 and pathofexile2.com", () => {
      expect(
        parseTradeUrl(
          "https://www.pathofexile.com/trade2/search/poe2/Standard/NK6Ec5"
        )
      ).toEqual({
        game: "poe2",
        league: "Standard",
        searchId: "NK6Ec5",
      });

      expect(
        parseTradeUrl(
          "https://www.pathofexile.com/trade2/search/poe2/Dawn%20of%20the%20Hunt/OQMzdqQUE/live"
        )
      ).toEqual({
        game: "poe2",
        league: "Dawn%20of%20the%20Hunt",
        searchId: "OQMzdqQUE",
      });

      expect(
        parseTradeUrl(
          "https://pathofexile2.com/trade/search/poe2/Standard/OQMzdqQUE"
        )
      ).toEqual({
        game: "poe2",
        league: "Standard",
        searchId: "OQMzdqQUE",
      });
    });

    it("returns null for invalid or non-PoE URLs without throwing", () => {
      expect(parseTradeUrl("")).toBeNull();
      expect(parseTradeUrl(null)).toBeNull();
      expect(parseTradeUrl(undefined)).toBeNull();
      expect(parseTradeUrl("https://google.com/trade/search/Standard/123")).toBeNull();
      expect(parseTradeUrl("https://www.pathofexile.com/trade/search/Standard")).toBeNull();
      expect(parseTradeUrl("not a url")).toBeNull();
    });
  });

  describe("isValidTradeUrl", () => {
    it("validates PoE 1 and PoE 2 URLs", () => {
      expect(
        isValidTradeUrl("https://www.pathofexile.com/trade/search/Standard/NK6Ec5")
      ).toBe(true);
      expect(
        isValidTradeUrl(
          "https://www.pathofexile.com/trade2/search/poe2/Standard/NK6Ec5"
        )
      ).toBe(true);
      expect(isValidTradeUrl("https://example.com/bad")).toBe(false);
    });
  });

  describe("getWebSocketUri", () => {
    it("builds PoE 1 and PoE 2 WebSocket URIs", () => {
      expect(
        getWebSocketUri("https://www.pathofexile.com/trade/search/Standard/NK6Ec5/live")
      ).toBe("wss://www.pathofexile.com/api/trade/live/Standard/NK6Ec5");

      expect(
        getWebSocketUri(
          "https://www.pathofexile.com/trade2/search/poe2/Dawn%20of%20the%20Hunt/OQMzdqQUE"
        )
      ).toBe(
        "wss://www.pathofexile.com/api/trade2/live/poe2/Dawn%20of%20the%20Hunt/OQMzdqQUE"
      );
    });

    it("throws descriptive error on invalid URL", () => {
      expect(() => getWebSocketUri("https://example.com/nope")).toThrow(
        /Invalid Path of Exile trade URL/
      );
    });
  });

  describe("getFetchUrl", () => {
    it("includes query param for PoE 1 and query + realm=poe2 for PoE 2", () => {
      expect(getFetchUrl(["id1", "id2"], "poe1", "NK6Ec5")).toBe(
        "https://www.pathofexile.com/api/trade/fetch/id1,id2?query=NK6Ec5"
      );
      expect(getFetchUrl(["id1", "id2"], "poe2", "OQMzdqQUE")).toBe(
        "https://www.pathofexile.com/api/trade2/fetch/id1,id2?query=OQMzdqQUE&realm=poe2"
      );
    });
  });

  describe("getWhisperUrl", () => {
    it("returns correct whisper endpoint per game", () => {
      expect(getWhisperUrl("poe1")).toBe(
        "https://www.pathofexile.com/api/trade/whisper"
      );
      expect(getWhisperUrl("poe2")).toBe(
        "https://www.pathofexile.com/api/trade2/whisper"
      );
    });
  });

  describe("replaceLeagueInUrl", () => {
    it("replaces league in PoE 1 and PoE 2 URLs with proper encoding", () => {
      expect(
        replaceLeagueInUrl(
          "https://www.pathofexile.com/trade/search/Standard/NK6Ec5/live",
          "Mercenaries"
        )
      ).toBe("https://www.pathofexile.com/trade/search/Mercenaries/NK6Ec5");

      expect(
        replaceLeagueInUrl(
          "https://www.pathofexile.com/trade2/search/poe2/Standard/OQMzdqQUE",
          "Dawn of the Hunt"
        )
      ).toBe(
        "https://www.pathofexile.com/trade2/search/poe2/Dawn%20of%20the%20Hunt/OQMzdqQUE"
      );
    });

    it("returns original URL if invalid", () => {
      expect(replaceLeagueInUrl("invalid", "Standard")).toBe("invalid");
    });
  });

  describe("stateless H4sI queries and getSearchUrl", () => {
    it("detects stateless H4sI search IDs vs short IDs", () => {
      expect(
        isStatelessSearchId(
          "H4sIAAAAAAAACjWLTQqAIBBGrxLf2hO47AztwsVkEwmi4oyLEO8eBm3fT4coaRPYjlw05AQLYd8qHZExDPQpDIu1Mvl72SZWmG8T2L3_AaUTBleIynUKN9x4AZqJSmleAAAA"
        )
      ).toBe(true);
      expect(isStatelessSearchId("NK6Ec5")).toBe(false);
      expect(isStatelessSearchId("")).toBe(false);
    });

    it("builds search POST URLs for PoE 1 and PoE 2", () => {
      expect(getSearchUrl("poe1", "Standard")).toBe(
        "https://www.pathofexile.com/api/trade/search/Standard"
      );
      expect(getSearchUrl("poe2", "Conquerors of Wraeclast")).toBe(
        "https://www.pathofexile.com/api/trade2/search/poe2/Conquerors%20of%20Wraeclast"
      );
    });
  });
});
