import { describe, it, expect, vi } from "vitest";
import { compareSemver } from "../src/shared/semver.js";
import {
  checkGithubReleaseUpdate,
  createUpdateService,
} from "../src/main/autoUpdater.js";

describe("semver & autoUpdater", () => {
  it("compares semantic versions accurately with or without leading v", () => {
    expect(compareSemver("2.0.1", "2.0.0")).toBe(1);
    expect(compareSemver("v2.1.0", "2.0.9")).toBe(1);
    expect(compareSemver("2.0.0", "v2.0.0")).toBe(0);
    expect(compareSemver("1.9.9", "2.0.0")).toBe(-1);
  });

  it("detects newer GitHub Release from API response", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: "v2.1.0",
        html_url: "https://github.com/HrithikkShinde/poe-kit/releases/tag/v2.1.0",
        body: "Added F5 hideout hotkey & PoE 2 mod parser",
        assets: [
          {
            name: "POE-Kit-Setup-2.1.0.exe",
            browser_download_url:
              "https://github.com/HrithikkShinde/poe-kit/releases/download/v2.1.0/POE-Kit-Setup-2.1.0.exe",
          },
        ],
      }),
    }));

    const res = await checkGithubReleaseUpdate({
      currentVersion: "2.0.0",
      owner: "HrithikkShinde",
      repo: "poe-kit",
      fetchImpl: fetchMock,
    });

    expect(res.status).toBe("available");
    expect(res.latestVersion).toBe("2.1.0");
    expect(res.downloadUrl).toContain("POE-Kit-Setup-2.1.0.exe");
    expect(res.releaseNotes).toContain("F5 hideout");
  });

  it("reports up-to-date when currentVersion matches or exceeds latest release", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: "v2.0.0",
        html_url: "https://github.com/HrithikkShinde/poe-kit/releases/tag/v2.0.0",
        body: "",
        assets: [],
      }),
    }));

    const res = await checkGithubReleaseUpdate({
      currentVersion: "2.0.0",
      owner: "HrithikkShinde",
      repo: "poe-kit",
      fetchImpl: fetchMock,
    });

    expect(res.status).toBe("up-to-date");
    expect(res.latestVersion).toBe("2.0.0");
  });

  it("handles 404 (no releases yet) and throws on HTTP 500", async () => {
    const res404 = await checkGithubReleaseUpdate({
      currentVersion: "2.0.0",
      fetchImpl: vi.fn(async () => ({ ok: false, status: 404 })),
    });
    expect(res404.status).toBe("up-to-date");

    await expect(
      checkGithubReleaseUpdate({
        currentVersion: "2.0.0",
        fetchImpl: vi.fn(async () => ({ ok: false, status: 500 })),
      })
    ).rejects.toThrow("500");
  });

  it("createUpdateService checks, emits states, opens download link in non-packaged mode, and handles errors", async () => {
    const events = [];
    const openedUrls = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        tag_name: "v2.2.0",
        html_url: "https://github.com/HrithikkShinde/poe-kit/releases/tag/v2.2.0",
        body: "Release notes",
        assets: [
          {
            name: "POE-Kit-Setup-2.2.0.exe",
            browser_download_url: "https://example.com/POE-Kit-Setup-2.2.0.exe",
          },
        ],
      }),
    }));

    try {
      const svc = createUpdateService({
        currentVersion: "2.0.0",
        isPackaged: false,
        onStatus: s => events.push(s.status),
        openExternal: url => openedUrls.push(url),
      });

      const checked = await svc.checkForUpdates();
      expect(checked.status).toBe("available");
      expect(events).toEqual(["checking", "available"]);

      await svc.downloadUpdate();
      expect(openedUrls).toEqual(["https://example.com/POE-Kit-Setup-2.2.0.exe"]);
      expect(svc.installUpdate()).toBe(false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
