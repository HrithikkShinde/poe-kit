import { describe, it, expect, vi } from "vitest";
import {
  parseRateLimitRules,
  computeCooldownMs,
  TradeRateLimiter,
} from "../src/shared/rateLimiter.js";

describe("rateLimiter", () => {
  describe("parseRateLimitRules", () => {
    it("parses multi-tier GGG rate limit headers", () => {
      const rules = parseRateLimitRules("12:4:60,16:12:300", "5:4:0,10:12:0");
      expect(rules).toEqual([
        { maxHits: 12, periodSec: 4, restrictionSec: 60, currentHits: 5, activeRestrictionSec: 0 },
        { maxHits: 16, periodSec: 12, restrictionSec: 300, currentHits: 10, activeRestrictionSec: 0 },
      ]);
    });

    it("returns empty array for missing headers", () => {
      expect(parseRateLimitRules(null, null)).toEqual([]);
      expect(parseRateLimitRules("", "")).toEqual([]);
    });
  });

  describe("computeCooldownMs", () => {
    it("uses Retry-After when present", () => {
      expect(computeCooldownMs([], "15")).toBe(15000);
    });

    it("returns restriction delay when a tier is restricted", () => {
      const rules = parseRateLimitRules("12:4:60", "13:4:45");
      expect(computeCooldownMs(rules, null)).toBe(45000);
    });

    it("backs off for period only when hits reach maxHits (not early)", () => {
      const belowMax = parseRateLimitRules("12:4:60,16:12:300", "11:4:0,5:12:0");
      expect(computeCooldownMs(belowMax, null)).toBe(0);
      const atMax = parseRateLimitRules("12:4:60,16:12:300", "12:4:0,5:12:0");
      expect(computeCooldownMs(atMax, null)).toBe(4000);
    });

    it("returns 0 when well within limits", () => {
      const rules = parseRateLimitRules("12:4:60", "2:4:0");
      expect(computeCooldownMs(rules, null)).toBe(0);
    });
  });

  describe("TradeRateLimiter", () => {
    it("serializes scheduled tasks and notifies status changes", async () => {
      const statusEvents = [];
      const limiter = new TradeRateLimiter({
        minIntervalMs: 10,
        onStatusChange: isLimited => statusEvents.push(isLimited),
      });

      const order = [];
      const results = await Promise.all([
        limiter.schedule(async () => {
          order.push(1);
          return "a";
        }),
        limiter.schedule(async () => {
          order.push(2);
          return "b";
        }),
      ]);

      expect(results).toEqual(["a", "b"]);
      expect(order).toEqual([1, 2]);
      expect(statusEvents).toEqual([]);
    });

    it("updates cooldown from response headers and emits rate-limit status", async () => {
      vi.useFakeTimers();
      const statusEvents = [];
      const limiter = new TradeRateLimiter({
        minIntervalMs: 0,
        onStatusChange: isLimited => statusEvents.push(isLimited),
      });

      const fakeHeaders = new Map([
        ["x-rate-limit-account", "6:4:60"],
        ["x-rate-limit-account-state", "6:4:0"],
      ]);

      limiter.updateFromHeaders({
        get: key => fakeHeaders.get(key.toLowerCase()) || null,
      });

      expect(limiter.isRateLimited()).toBe(true);
      expect(statusEvents).toContain(true);

      vi.advanceTimersByTime(4100);
      expect(limiter.isRateLimited()).toBe(false);
      vi.useRealTimers();
    });
  });
});
