import { BrowserWindow, session } from "electron";
import { BASE_URLS } from "../shared/constants.js";

/**
 * Opens an embedded Path of Exile login window so the user can sign in normally
 * (including any Cloudflare check or 2FA). Once signed in, captures POESESSID,
 * cf_clearance, and the exact Chromium User-Agent from Electron's cookie jar.
 */
export const openPoeLoginWindow = parentWindow =>
  new Promise((resolve, reject) => {
    const authPartition = "persist:poe-auth";
    const authSession = session.fromPartition(authPartition);

    const authWin = new BrowserWindow({
      width: 980,
      height: 760,
      parent: parentWindow || undefined,
      title: "Sign in to Path of Exile",
      autoHideMenuBar: true,
      webPreferences: {
        partition: authPartition,
        nodeIntegration: false,
        contextIsolation: true,
      },
    });

    let settled = false;

    const tryCaptureCookies = async currentUrl => {
      if (settled) return;
      try {
        const parsed = new URL(currentUrl);
        if (!parsed.hostname.endsWith("pathofexile.com")) return;
        if (parsed.pathname.startsWith("/login")) return;

        const cookies = await authSession.cookies.get({
          url: BASE_URLS.SITE_ORIGIN,
        });
        const sessionCookie = cookies.find(c => c.name === "POESESSID");
        if (!sessionCookie || !sessionCookie.value) return;

        const cfCookie = cookies.find(c => c.name === "cf_clearance");
        const userAgent = authWin.webContents.getUserAgent();

        settled = true;
        authWin.close();
        resolve({
          poeSessionId: sessionCookie.value,
          cfClearance: cfCookie?.value || "",
          userAgent,
        });
      } catch {
        // Ignore transient URL parse errors during redirects
      }
    };

    authWin.webContents.on("did-navigate", (_event, url) => {
      tryCaptureCookies(url);
    });

    authWin.webContents.on("did-navigate-in-page", (_event, url) => {
      tryCaptureCookies(url);
    });

    authWin.on("closed", () => {
      if (!settled) {
        settled = true;
        resolve(null);
      }
    });

    authWin.loadURL(BASE_URLS.LOGIN_URL).catch(err => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
