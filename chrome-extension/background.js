const BRIDGE_URL = "http://127.0.0.1:49152/sync-session";
const POE_URL = "https://www.pathofexile.com";

let lastSyncedKey = "";

async function autoSyncSession() {
  try {
    const [sessCookie, cfCookie] = await Promise.all([
      chrome.cookies.get({ url: POE_URL, name: "POESESSID" }),
      chrome.cookies.get({ url: POE_URL, name: "cf_clearance" }),
    ]);

    const poeSessionId = sessCookie?.value || "";
    const cfClearance = cfCookie?.value || "";
    if (!poeSessionId) return;

    const key = `${poeSessionId}|${cfClearance}`;
    if (key === lastSyncedKey) return;

    const res = await fetch(BRIDGE_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        poeSessionId,
        cfClearance,
        userAgent: navigator.userAgent,
      }),
    });

    if (res.ok) {
      lastSyncedKey = key;
    }
  } catch {
    // Desktop app not running yet — silently skip until next PoE visit
  }
}

// Auto-sync whenever a Path of Exile tab finishes loading in Chrome
chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (
    changeInfo.status === "complete" &&
    typeof tab?.url === "string" &&
    /^https:\/\/(www\.)?pathofexile2?\.com\//i.test(tab.url)
  ) {
    autoSyncSession();
  }
});

// Auto-sync whenever POESESSID or cf_clearance changes in Chrome
chrome.cookies.onChanged.addListener(changeInfo => {
  const name = changeInfo?.cookie?.name;
  const domain = changeInfo?.cookie?.domain || "";
  if (
    !changeInfo.removed &&
    domain.includes("pathofexile.com") &&
    (name === "POESESSID" || name === "cf_clearance")
  ) {
    lastSyncedKey = "";
    autoSyncSession();
  }
});
