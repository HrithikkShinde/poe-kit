import http from "http";

export const LOCAL_BRIDGE_PORT = 49152;
const MAX_BODY_BYTES = 16 * 1024;

const isAllowedOrigin = origin =>
  typeof origin === "string" &&
  (origin.startsWith("chrome-extension://") ||
    origin.startsWith("moz-extension://"));

const sendJson = (res, statusCode, payload, origin) => {
  const headers = {
    "Content-Type": "application/json",
  };
  if (isAllowedOrigin(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }
  res.writeHead(statusCode, headers);
  res.end(JSON.stringify(payload));
};

const readBody = req =>
  new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", chunk => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(new Error("Payload too large"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });

export const createLocalBridge = ({
  port = LOCAL_BRIDGE_PORT,
  onSyncSession = () => {},
  onAddSearch = null,
  onAddBookmark = null,
} = {}) => {
  const server = http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    const urlPath = (req.url || "").split("?")[0];

    if (req.method === "OPTIONS") {
      sendJson(res, 204, {}, origin);
      return;
    }

    if (req.method === "GET" && urlPath === "/health") {
      sendJson(res, 200, { ok: true, app: "poe-live-search-manager" }, origin);
      return;
    }

    if (req.method === "POST" && urlPath === "/sync-session") {
      let rawBody;
      try {
        rawBody = await readBody(req);
      } catch (err) {
        sendJson(res, 413, { ok: false, error: err.message }, origin);
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        sendJson(res, 400, { ok: false, error: "Invalid JSON body" }, origin);
        return;
      }

      const poeSessionId =
        typeof parsed?.poeSessionId === "string"
          ? parsed.poeSessionId.trim()
          : "";
      const cfClearance =
        typeof parsed?.cfClearance === "string"
          ? parsed.cfClearance.trim()
          : "";
      const userAgent =
        typeof parsed?.userAgent === "string" ? parsed.userAgent.trim() : "";

      if (!poeSessionId) {
        sendJson(
          res,
          400,
          { ok: false, error: "poeSessionId is required" },
          origin
        );
        return;
      }

      try {
        await onSyncSession({ poeSessionId, cfClearance, userAgent });
        sendJson(res, 200, { ok: true }, origin);
      } catch (err) {
        sendJson(
          res,
          500,
          { ok: false, error: err.message || "Failed to save session" },
          origin
        );
      }
      return;
    }

    if (req.method === "POST" && (urlPath === "/add-search" || urlPath === "/add-bookmark")) {
      let rawBody;
      try {
        rawBody = await readBody(req);
      } catch (err) {
        sendJson(res, 413, { ok: false, error: err.message }, origin);
        return;
      }

      let parsed;
      try {
        parsed = JSON.parse(rawBody);
      } catch {
        sendJson(res, 400, { ok: false, error: "Invalid JSON body" }, origin);
        return;
      }

      const searchUrl =
        typeof parsed?.searchUrl === "string" ? parsed.searchUrl.trim() : "";
      const name = typeof parsed?.name === "string" ? parsed.name.trim() : "";

      if (!searchUrl) {
        sendJson(res, 400, { ok: false, error: "searchUrl is required" }, origin);
        return;
      }

      try {
        const handler = urlPath === "/add-search" ? onAddSearch : onAddBookmark;
        if (typeof handler !== "function") {
          sendJson(res, 501, { ok: false, error: "Not configured" }, origin);
          return;
        }
        await handler({ searchUrl, name });
        sendJson(res, 200, { ok: true }, origin);
      } catch (err) {
        sendJson(
          res,
          400,
          { ok: false, error: err.message || "Request failed" },
          origin
        );
      }
      return;
    }

    sendJson(res, 404, { ok: false, error: "Not found" }, origin);
  });

  const start = () =>
    new Promise((resolve, reject) => {
      server.once("error", reject);
      server.listen(port, "127.0.0.1", () => {
        server.removeListener("error", reject);
        const addr = server.address();
        resolve({ host: "127.0.0.1", port: addr.port });
      });
    });

  const stop = () =>
    new Promise(resolve => {
      if (!server.listening) {
        resolve();
        return;
      }
      server.close(() => resolve());
    });

  return { start, stop };
};
