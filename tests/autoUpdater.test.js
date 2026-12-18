import { describe, it, expect, vi } from "vitest";
import { compareSemver } from "../src/shared/semver.js";
import { checkGithubReleaseUpdate } from "../src/main/autoUpdater.js";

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
});
