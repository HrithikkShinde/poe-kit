import { describe, it, expect } from "vitest";
import fs from "fs";
import os from "os";
import path from "path";
import { ConfigStore } from "../src/main/configStore.js";

describe("ConfigStore", () => {
  it("persists and reloads JSON values atomically", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "poe-lsm-test-"));
    const filePath = path.join(tmpDir, "config.json");

    const store1 = new ConfigStore(filePath);
    expect(store1.get("missing", "fallback")).toBe("fallback");

    store1.set("poeSessionId", "abc123");
    store1.set("resultsLimit", 50);

    const store2 = new ConfigStore(filePath);
    expect(store2.get("poeSessionId")).toBe("abc123");
    expect(store2.get("resultsLimit")).toBe(50);

    store2.delete("poeSessionId");
    expect(store2.get("poeSessionId", null)).toBeNull();

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it("handles corrupt JSON gracefully without crashing", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "poe-lsm-corrupt-"));
    const filePath = path.join(tmpDir, "config.json");
    fs.writeFileSync(filePath, "{bad json", "utf8");

    const store = new ConfigStore(filePath);
    expect(store.get("anything", "default")).toBe("default");

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });
});
