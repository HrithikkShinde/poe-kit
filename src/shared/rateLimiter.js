/**
 * Parses GGG multi-tier rate limit headers:
 *   x-rate-limit-account:       "12:4:60,16:12:300"
 *   x-rate-limit-account-state: "5:4:0,10:12:0"
 */
export const parseRateLimitRules = (limitHeader, stateHeader) => {
  if (!limitHeader || typeof limitHeader !== "string") {
    return [];
  }

  const limitParts = limitHeader.split(",").map(s => s.trim()).filter(Boolean);
  const stateParts =
    typeof stateHeader === "string"
      ? stateHeader.split(",").map(s => s.trim())
      : [];

  return limitParts
    .map((limitRule, idx) => {
      const [maxHits, periodSec, restrictionSec] = limitRule
        .split(":")
        .map(Number);
      const [currentHits = 0, , activeRestrictionSec = 0] = (
        stateParts[idx] || ""
      )
        .split(":")
        .map(Number);

      if (!Number.isFinite(maxHits) || !Number.isFinite(periodSec)) {
        return null;
      }

      return {
        maxHits,
        periodSec,
        restrictionSec: Number.isFinite(restrictionSec) ? restrictionSec : 0,
        currentHits: Number.isFinite(currentHits) ? currentHits : 0,
        activeRestrictionSec: Number.isFinite(activeRestrictionSec)
          ? activeRestrictionSec
          : 0,
      };
    })
    .filter(Boolean);
};

export const computeCooldownMs = (rules, retryAfterHeader) => {
  if (retryAfterHeader !== null && retryAfterHeader !== undefined) {
    const retrySec = Number(retryAfterHeader);
    if (Number.isFinite(retrySec) && retrySec > 0) {
      return retrySec * 1000;
    }
  }

  if (!Array.isArray(rules) || rules.length === 0) {
    return 0;
  }

  let maxDelayMs = 0;
  for (const rule of rules) {
    if (rule.activeRestrictionSec > 0) {
      maxDelayMs = Math.max(maxDelayMs, rule.activeRestrictionSec * 1000);
    } else if (rule.currentHits >= Math.max(1, rule.maxHits - 1)) {
      maxDelayMs = Math.max(maxDelayMs, rule.periodSec * 1000);
    }
  }

  return maxDelayMs;
};

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export class TradeRateLimiter {
  constructor({ minIntervalMs = 1500, onStatusChange = () => {} } = {}) {
    this.minIntervalMs = minIntervalMs;
    this.onStatusChange = onStatusChange;
    this.nextAllowedAt = 0;
    this.cooldownUntil = 0;
    this.queue = Promise.resolve();
    this.rateLimited = false;
    this.clearTimer = null;
  }

  isRateLimited() {
    return this.rateLimited && Date.now() < this.cooldownUntil;
  }

  _setRateLimited(nextState) {
    if (this.rateLimited !== nextState) {
      this.rateLimited = nextState;
      this.onStatusChange(nextState);
    }
  }

  updateFromHeaders(headers) {
    if (!headers || typeof headers.get !== "function") return;

    const retryAfter = headers.get("retry-after");
    const accountRules = parseRateLimitRules(
      headers.get("x-rate-limit-account"),
      headers.get("x-rate-limit-account-state")
    );
    const ipRules = parseRateLimitRules(
      headers.get("x-rate-limit-ip"),
      headers.get("x-rate-limit-ip-state")
    );

    const delayMs = Math.max(
      computeCooldownMs(accountRules, retryAfter),
      computeCooldownMs(ipRules, retryAfter)
    );

    if (delayMs > 0) {
      const target = Date.now() + delayMs;
      if (target > this.cooldownUntil) {
        this.cooldownUntil = target;
      }
      this._setRateLimited(true);
      if (this.clearTimer) clearTimeout(this.clearTimer);
      this.clearTimer = setTimeout(() => {
        if (Date.now() >= this.cooldownUntil) {
          this._setRateLimited(false);
        }
      }, delayMs + 50);
    }
  }

  schedule(taskFn) {
    const run = async () => {
      const now = Date.now();
      const waitUntil = Math.max(this.nextAllowedAt, this.cooldownUntil);
      if (waitUntil > now) {
        await sleep(waitUntil - now);
      }
      this.nextAllowedAt = Date.now() + this.minIntervalMs;
      return taskFn();
    };

    const resultPromise = this.queue.then(run, run);
    this.queue = resultPromise.catch(() => {});
    return resultPromise;
  }
}
