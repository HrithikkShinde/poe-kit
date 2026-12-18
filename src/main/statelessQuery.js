import zlib from "zlib";
import { isStatelessSearchId } from "../shared/tradeUrl.js";

/**
 * Decodes GGG's stateless base64url-encoded gzipped trade query ("H4sI...")
 * into the raw JSON query object expected by POST /api/trade[2]/search/...
 */
export const decodeStatelessQuery = searchId => {
  if (!isStatelessSearchId(searchId)) {
    return null;
  }

  try {
    const base64 = searchId.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
    const buffer = Buffer.from(padded, "base64");
    const jsonText = zlib.gunzipSync(buffer).toString("utf8");
    const parsed = JSON.parse(jsonText);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
};
