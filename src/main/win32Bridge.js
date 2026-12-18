import { spawn } from "child_process";
import fs from "fs";
import path from "path";

export const createWin32Bridge = ({
  binaryPath,
  onFocusChange = () => {},
} = {}) => {
  let proc = null;
  let buffer = "";
  let pendingCopyResolve = null;
  let currentFocus = "other";

  const start = () => {
    if (process.platform !== "win32") return false;
    if (!binaryPath || !fs.existsSync(binaryPath)) return false;

    proc = spawn(binaryPath, [], {
      windowsHide: true,
      stdio: ["pipe", "pipe", "ignore"],
    });

    proc.stdout.setEncoding("utf8");
    proc.stdout.on("data", chunk => {
      buffer += chunk;
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() || "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (line.startsWith("FOCUS:")) {
          const next = line.slice(6);
          if (next !== currentFocus) {
            currentFocus = next;
            onFocusChange(next);
          }
        } else if (line.startsWith("COPIED:")) {
          const [xStr, yStr] = line.slice(7).split(",");
          const pt = { x: Number(xStr) || 0, y: Number(yStr) || 0 };
          if (pendingCopyResolve) {
            const resolve = pendingCopyResolve;
            pendingCopyResolve = null;
            resolve(pt);
          }
        }
      }
    });

    proc.on("exit", () => {
      proc = null;
      if (currentFocus !== "other") {
        currentFocus = "other";
        onFocusChange("other");
      }
    });

    return true;
  };

  const triggerCopy = () =>
    new Promise(resolve => {
      if (!proc || !proc.stdin || proc.killed) {
        resolve(null);
        return;
      }
      pendingCopyResolve = resolve;
      const timeout = setTimeout(() => {
        if (pendingCopyResolve === resolve) {
          pendingCopyResolve = null;
          resolve(null);
        }
      }, 400);

      const origResolve = pendingCopyResolve;
      pendingCopyResolve = pt => {
        clearTimeout(timeout);
        origResolve(pt);
      };

      try {
        proc.stdin.write("COPY\n");
      } catch {
        clearTimeout(timeout);
        pendingCopyResolve = null;
        resolve(null);
      }
    });

  const sendChatCommand = command => {
    if (!proc || !proc.stdin || proc.killed) return false;
    const clean = String(command || "")
      .split(/\r?\n/)[0]
      .trim();
    if (!clean) return false;
    try {
      proc.stdin.write(`CHAT:${clean}\n`);
      return true;
    } catch {
      return false;
    }
  };

  const stop = () => {
    if (!proc) return;
    try {
      proc.stdin?.write("QUIT\n");
    } catch {
      // Ignore write error on shutdown
    }
    try {
      proc.kill();
    } catch {
      // Ignore kill error
    }
    proc = null;
  };

  return {
    start,
    stop,
    triggerCopy,
    sendChatCommand,
    getFocusedGame: () => currentFocus,
  };
};

export const resolveWin32HelperPath = appRoot => {
  const candidates = [
    path.join(appRoot, "win32-helper", "target", "release", "exile-win32-helper.exe"),
    path.join(process.resourcesPath || "", "exile-win32-helper.exe"),
  ];
  return candidates.find(p => p && fs.existsSync(p)) || null;
};
