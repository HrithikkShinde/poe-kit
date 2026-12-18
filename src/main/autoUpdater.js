import { compareSemver } from "../shared/semver.js";

export const DEFAULT_GITHUB_OWNER = "HrithikkShinde";
export const DEFAULT_GITHUB_REPO = "poe-kit";

export const checkGithubReleaseUpdate = async ({
  currentVersion = "2.0.0",
  owner = DEFAULT_GITHUB_OWNER,
  repo = DEFAULT_GITHUB_REPO,
  fetchImpl = globalThis.fetch,
} = {}) => {
  const url = `https://api.github.com/repos/${owner}/${repo}/releases/latest`;
  const response = await fetchImpl(url, {
    method: "GET",
    headers: {
      Accept: "application/vnd.github+json",
      "User-Agent": `poe-kit/${currentVersion}`,
    },
  });

  if (response.status === 404) {
    return {
      status: "up-to-date",
      currentVersion,
      latestVersion: currentVersion,
      releaseUrl: `https://github.com/${owner}/${repo}/releases`,
      downloadUrl: "",
      releaseNotes: "",
    };
  }

  if (!response.ok) {
    throw new Error(`GitHub update check failed (HTTP ${response.status})`);
  }

  const data = await response.json();
  const latestVersion = String(data?.tag_name || currentVersion).replace(/^v/i, "");
  const assets = Array.isArray(data?.assets) ? data.assets : [];
  const setupAsset =
    assets.find(a => /setup.*\.exe$/i.test(a?.name || "")) ||
    assets.find(a => /\.exe$/i.test(a?.name || ""));

  const isNewer = compareSemver(latestVersion, currentVersion) > 0;
  return {
    status: isNewer ? "available" : "up-to-date",
    currentVersion,
    latestVersion,
    releaseUrl:
      data?.html_url || `https://github.com/${owner}/${repo}/releases`,
    downloadUrl: setupAsset?.browser_download_url || data?.html_url || "",
    releaseNotes: String(data?.body || "").slice(0, 600),
  };
};

export const createUpdateService = ({
  currentVersion = "2.0.0",
  isPackaged = false,
  owner = DEFAULT_GITHUB_OWNER,
  repo = DEFAULT_GITHUB_REPO,
  onStatus = () => {},
  openExternal = () => {},
} = {}) => {
  let state = {
    status: "idle", // idle | checking | available | downloading | downloaded | up-to-date | error
    currentVersion,
    latestVersion: currentVersion,
    progress: 0,
    releaseUrl: `https://github.com/${owner}/${repo}/releases`,
    downloadUrl: "",
    releaseNotes: "",
    canSelfInstall: Boolean(isPackaged),
    error: "",
  };

  let nativeUpdater = null;

  const emit = patch => {
    state = { ...state, ...patch };
    onStatus(state);
    return state;
  };

  const initNativeUpdater = async () => {
    if (!isPackaged || nativeUpdater) return nativeUpdater;
    try {
      const mod = await import("electron-updater");
      const updater = mod?.autoUpdater || mod?.default?.autoUpdater;
      if (!updater) return null;
      updater.autoDownload = false;
      updater.autoInstallOnAppQuit = true;

      updater.on("checking-for-update", () => emit({ status: "checking", error: "" }));
      updater.on("update-available", info =>
        emit({
          status: "available",
          latestVersion: info?.version || state.latestVersion,
          releaseNotes: typeof info?.releaseNotes === "string" ? info.releaseNotes.slice(0, 600) : "",
          canSelfInstall: true,
        })
      );
      updater.on("update-not-available", info =>
        emit({
          status: "up-to-date",
          latestVersion: info?.version || currentVersion,
        })
      );
      updater.on("download-progress", p =>
        emit({
          status: "downloading",
          progress: Math.round(Number(p?.percent) || 0),
        })
      );
      updater.on("update-downloaded", info =>
        emit({
          status: "downloaded",
          latestVersion: info?.version || state.latestVersion,
          progress: 100,
        })
      );
      updater.on("error", err =>
        emit({
          status: "error",
          error: err?.message || String(err),
        })
      );
      nativeUpdater = updater;
      return nativeUpdater;
    } catch {
      return null;
    }
  };

  const checkForUpdates = async () => {
    emit({ status: "checking", error: "" });
    try {
      const updater = await initNativeUpdater();
      if (updater) {
        await updater.checkForUpdates();
        return state;
      }
      const res = await checkGithubReleaseUpdate({
        currentVersion,
        owner,
        repo,
      });
      return emit({ ...res, canSelfInstall: false, error: "" });
    } catch (err) {
      return emit({
        status: "error",
        error: err?.message || String(err),
      });
    }
  };

  const downloadUpdate = async () => {
    if (nativeUpdater && isPackaged) {
      emit({ status: "downloading", progress: 0, error: "" });
      await nativeUpdater.downloadUpdate();
      return state;
    }
    const target = state.downloadUrl || state.releaseUrl;
    if (target) {
      openExternal(target);
    }
    return state;
  };

  const installUpdate = () => {
    if (nativeUpdater && isPackaged && state.status === "downloaded") {
      nativeUpdater.quitAndInstall(false, true);
      return true;
    }
    return false;
  };

  return {
    getState: () => state,
    checkForUpdates,
    downloadUpdate,
    installUpdate,
  };
};
