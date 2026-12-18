import { execFile } from "child_process";
import { GAMES } from "../shared/constants.js";

let cachedResult = { game: null, checkedAt: 0 };
const CACHE_TTL_MS = 3000;

/**
 * Detects whether Path of Exile 1 or Path of Exile 2 is currently running on Windows.
 * Returns "poe2", "poe1", or null if neither process is running.
 */
export const detectRunningPoeGame = () =>
  new Promise(resolve => {
    if (process.platform !== "win32") {
      resolve(null);
      return;
    }

    if (Date.now() - cachedResult.checkedAt < CACHE_TTL_MS) {
      resolve(cachedResult.game);
      return;
    }

    execFile(
      "tasklist",
      ["/FO", "CSV", "/NH"],
      { timeout: 1500 },
      (err, stdout) => {
        if (err || !stdout) {
          resolve(null);
          return;
        }
        const lower = stdout.toLowerCase();
        let detected = null;
        if (lower.includes("pathofexile2")) {
          detected = GAMES.POE2;
        } else if (lower.includes("pathofexile")) {
          detected = GAMES.POE1;
        }
        cachedResult = { game: detected, checkedAt: Date.now() };
        resolve(detected);
      }
    );
  });
