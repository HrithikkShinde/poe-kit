import fs from "fs";
import path from "path";

export const SYNC_FILENAME = "exile-live-data.json";

export const savePortableData = (dirPath, payload) => {
  if (!dirPath || typeof dirPath !== "string" || !dirPath.trim()) {
    throw new Error("Invalid data folder path.");
  }

  const targetDir = dirPath.trim();
  fs.mkdirSync(targetDir, { recursive: true });

  // Strip any secret keys defensively — credentials never leave local AppData
  const safePayload = {
    version: 3,
    updatedAt: new Date().toISOString(),
    wsConnections: Array.isArray(payload?.wsConnections)
      ? payload.wsConnections
      : [],
    bookmarkFolders: Array.isArray(payload?.bookmarkFolders)
      ? payload.bookmarkFolders
      : [],
    ignoredSellers: Array.isArray(payload?.ignoredSellers)
      ? payload.ignoredSellers
      : [],
    settings:
      payload?.settings && typeof payload.settings === "object"
        ? { ...payload.settings }
        : {},
  };

  const filePath = path.join(targetDir, SYNC_FILENAME);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(safePayload, null, 2), "utf8");
  fs.renameSync(tmpPath, filePath);
  return filePath;
};

export const loadPortableData = dirPath => {
  if (!dirPath || typeof dirPath !== "string" || !dirPath.trim()) {
    return null;
  }

  const filePath = path.join(dirPath.trim(), SYNC_FILENAME);
  if (!fs.existsSync(filePath)) {
    return null;
  }

  try {
    const raw = fs.readFileSync(filePath, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      wsConnections: Array.isArray(parsed.wsConnections)
        ? parsed.wsConnections
        : [],
      bookmarkFolders: Array.isArray(parsed.bookmarkFolders)
        ? parsed.bookmarkFolders
        : [],
      ignoredSellers: Array.isArray(parsed.ignoredSellers)
        ? parsed.ignoredSellers
        : [],
      settings:
        parsed.settings && typeof parsed.settings === "object"
          ? parsed.settings
          : {},
      updatedAt: parsed.updatedAt || null,
    };
  } catch {
    return null;
  }
};
