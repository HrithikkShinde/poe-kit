import { describe, it, expect, afterEach } from "vitest";
import { createLocalBridge } from "../src/main/localBridge.js";

describe("localBridge", () => {
  let bridge = null;

  afterEach(async () => {
    if (bridge) {
      await bridge.stop();
      bridge = null;
    }
  });

  it("responds to /health and syncs valid credentials on /sync-session", async () => {
    let received = null;
    bridge = createLocalBridge({
      port: 0,
      onSyncSession: creds => {
        received = creds;
      },
    });
    const { port } = await bridge.start();
    const base = `http://127.0.0.1:${port}`;

    const health = await fetch(`${base}/health`);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({
      ok: true,
      app: "poe-live-search-manager",
    });

    const syncRes = await fetch(`${base}/sync-session`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "chrome-extension://abcdefghijklmnop",
      },
      body: JSON.stringify({
        poeSessionId: "  sess_abc123  ",
        cfClearance: "cf_xyz789",
        userAgent: "Mozilla/5.0 Chrome/131.0",
      }),
    });

    expect(syncRes.status).toBe(200);
    expect(syncRes.headers.get("access-control-allow-origin")).toBe(
      "chrome-extension://abcdefghijklmnop"
    );
    expect(await syncRes.json()).toEqual({ ok: true });
    expect(received).toEqual({
      poeSessionId: "sess_abc123",
      cfClearance: "cf_xyz789",
      userAgent: "Mozilla/5.0 Chrome/131.0",
    });
  });

  it("rejects missing poeSessionId, malformed JSON, and non-extension CORS origins", async () => {
    bridge = createLocalBridge({
      port: 0,
      onSyncSession: () => {},
    });
    const { port } = await bridge.start();
    const base = `http://127.0.0.1:${port}`;

    const missingRes = await fetch(`${base}/sync-session`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: "https://evil.example.com",
      },
      body: JSON.stringify({ cfClearance: "only_cf" }),
    });
    expect(missingRes.status).toBe(400);
    expect(missingRes.headers.get("access-control-allow-origin")).toBeNull();

    const badJson = await fetch(`${base}/sync-session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{not json",
    });
    expect(badJson.status).toBe(400);

    const notFound = await fetch(`${base}/unknown`);
    expect(notFound.status).toBe(404);
  });
});
