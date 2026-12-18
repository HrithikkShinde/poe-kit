export const DEFAULT_CHAT_HOTKEYS = [
  { id: "hideout", key: "F5", command: "/hideout", label: "Teleport to Hideout", enabled: true },
  { id: "leave", key: "F6", command: "/leave", label: "Leave Party", enabled: false },
  { id: "dnd", key: "F7", command: "/dnd", label: "Toggle Do Not Disturb", enabled: false },
  { id: "exit", key: "F9", command: "/exit", label: "Logout to Character Select", enabled: false },
];

const normalizeKey = raw => {
  const s = String(raw || "").trim();
  if (!s) return "";
  // Normalize function keys f1..f24 -> F1..F24
  if (/^f\d{1,2}$/i.test(s)) return s.toUpperCase();
  return s;
};

export const sanitizeChatHotkeys = list => {
  if (!Array.isArray(list)) return DEFAULT_CHAT_HOTKEYS.map(h => ({ ...h }));

  const seenKeys = new Set();
  const result = [];

  for (const item of list) {
    const key = normalizeKey(item?.key);
    const firstLine = String(item?.command || "")
      .split(/\r?\n/)[0]
      .trim();
    if (!key || !firstLine) continue;

    const dedupeKey = key.toLowerCase();
    if (seenKeys.has(dedupeKey)) continue;
    seenKeys.add(dedupeKey);

    result.push({
      id: String(item?.id || key.toLowerCase()),
      key,
      command: firstLine.slice(0, 120),
      label: String(item?.label || firstLine).trim().slice(0, 48),
      enabled: Boolean(item?.enabled),
    });
  }

  return result;
};
