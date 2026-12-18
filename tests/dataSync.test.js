import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import {
  savePortableData,
  loadPortableData,
  SYNC_FILENAME,
} from "../src/main/dataSync.js";

describe("dataSync", () => {
  it("saves and reloads portable data atomically without leaking secrets", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "exile-sync-"));
    const nested = path.join(tmpDir, "POE Tool Kit", "POE live search");

    const savedPath = savePortableData(nested, {
      wsConnections: [{ id: "1", name: "Ring", searchUrl: "https://www.pathofexile.com/trade2/search/poe2/Standard/abc" }],
      bookmarkFolders: [{ id: "f1", title: "Rings", game: "poe2", bookmarks: [] }],
      ignoredSellers: ["PriceFixer#123"],
      settings: { soundStyle: "marimba", soundVolume: 45 },
      poeSessionId: "SECRET_SHOULD_NOT_SAVE",
      cfClearance: "SECRET_CF",
    });

    expect(savedPath).toBe(path.join(nested, SYNC_FILENAME));
    const rawText = fs.readFileSync(savedPath, "utf8");
    expect(rawText).not.toContain("SECRET_SHOULD_NOT_SAVE");
    expect(rawText).not.toContain("SECRET_CF");

    const loaded = loadPortableData(nested);
    expect(loaded.wsConnections).toHaveLength(1);
    expect(loaded.bookmarkFolders).toHaveLength(1);
    expect(loaded.ignoredSellers).toEqual(["PriceFixer#123"]);
    expect(loaded.settings.soundStyle).toBe("marimba");

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("returns null for missing folder or corrupt JSON", () => {
    expect(loadPortableData("")).toBeNull();
    expect(loadPortableData("Z:\\does\\not\\exist\\12345")).toBeNull();
  });
});
