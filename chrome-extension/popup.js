const BRIDGE_BASE = "http://127.0.0.1:49152";
const POE_URL = "https://www.pathofexile.com";

const poeStatusEl = document.getElementById("poeStatus");
const cfStatusEl = document.getElementById("cfStatus");
const appStatusEl = document.getElementById("appStatus");
const tabStatusEl = document.getElementById("tabStatus");
const labelInput = document.getElementById("labelInput");
const syncBtn = document.getElementById("syncBtn");
const trackLiveBtn = document.getElementById("trackLiveBtn");
const saveBmBtn = document.getElementById("saveBmBtn");
const statusEl = document.getElementById("status");

let cachedCookies = { poeSessionId: "", cfClearance: "" };
let appOnline = false;
let currentTradeUrl = "";

const isPoeTradeSearchUrl = url =>
  typeof url === "string" &&
  /^https:\/\/(www\.)?pathofexile2?\.com\/trade2?\/search\/.+/i.test(url);

async function getCookie(name) {
  const c = await chrome.cookies.get({ url: POE_URL, name });
  return c?.value || "";
}

async function checkState() {
  const [poeSessionId, cfClearance, tabs] = await Promise.all([
    getCookie("POESESSID"),
    getCookie("cf_clearance"),
    chrome.tabs.query({ active: true, currentWindow: true }),
  ]);

  cachedCookies = { poeSessionId, cfClearance };
  const activeTab = tabs?.[0];
  const tabUrl = activeTab?.url || "";
  currentTradeUrl = isPoeTradeSearchUrl(tabUrl) ? tabUrl : "";

  poeStatusEl.textContent = poeSessionId ? "Found" : "Not signed in";
  poeStatusEl.className = poeSessionId ? "ok" : "miss";

  cfStatusEl.textContent = cfClearance ? "Found" : "None (optional)";
  cfStatusEl.className = cfClearance ? "ok" : "warn";

  tabStatusEl.textContent = currentTradeUrl
    ? currentTradeUrl.includes("/trade2/")
      ? "PoE 2 Search Ready"
      : "PoE 1 Search Ready"
    : "Not a PoE trade search";
  tabStatusEl.className = currentTradeUrl ? "ok" : "warn";

  try {
    const res = await fetch(`${BRIDGE_BASE}/health`);
    appOnline = res.ok;
  } catch {
    appOnline = false;
  }

  appStatusEl.textContent = appOnline ? "Running" : "Not running";
  appStatusEl.className = appOnline ? "ok" : "miss";

  syncBtn.disabled = !(poeSessionId && appOnline);
  trackLiveBtn.disabled = !(currentTradeUrl && appOnline);
  saveBmBtn.disabled = !(currentTradeUrl && appOnline);

  if (!appOnline) {
    statusEl.textContent = "Open Exile Live desktop app first.";
  } else if (!poeSessionId) {
    statusEl.textContent = "Sign in on pathofexile.com in Chrome first.";
  } else {
    statusEl.textContent = "Ready.";
  }
}

syncBtn.addEventListener("click", async () => {
  syncBtn.disabled = true;
  statusEl.textContent = "Syncing session...";
  try {
    const res = await fetch(`${BRIDGE_BASE}/sync-session`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        poeSessionId: cachedCookies.poeSessionId,
        cfClearance: cachedCookies.cfClearance,
        userAgent: navigator.userAgent,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    statusEl.textContent = "Session synced! Both app & Trade Browser are logged in.";
    statusEl.className = "ok";
  } catch (err) {
    statusEl.textContent = `Sync failed: ${err.message}`;
    statusEl.className = "miss";
  } finally {
    syncBtn.disabled = false;
  }
});

async function sendTab(endpoint, successMsg) {
  statusEl.textContent = "Sending tab to app...";
  try {
    const res = await fetch(`${BRIDGE_BASE}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        searchUrl: currentTradeUrl,
        name: labelInput.value.trim(),
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) throw new Error(data.error || `HTTP ${res.status}`);
    statusEl.textContent = successMsg;
    statusEl.className = "ok";
    labelInput.value = "";
  } catch (err) {
    statusEl.textContent = `Failed: ${err.message}`;
    statusEl.className = "miss";
  }
}

trackLiveBtn.addEventListener("click", () =>
  sendTab("/add-search", "Added to Live Searches!")
);

saveBmBtn.addEventListener("click", () =>
  sendTab("/add-bookmark", "Saved to Bookmarks (Chrome Captures)!")
);

checkState();
