import { describe, it, expect } from "vitest";
import {
  DEFAULT_CHAT_HOTKEYS,
  sanitizeChatHotkeys,
} from "../src/shared/chatHotkeys.js";

describe("chatHotkeys", () => {
  it("provides F5 -> /hideout enabled by default", () => {
    const f5 = DEFAULT_CHAT_HOTKEYS.find(h => h.key === "F5");
    expect(f5).toBeDefined();
    expect(f5.command).toBe("/hideout");
    expect(f5.enabled).toBe(true);
  });

  it("sanitizes custom hotkeys, strips newlines, and drops invalid entries", () => {
    const cleaned = sanitizeChatHotkeys([
      { id: "1", key: "f5", command: "/hideout\r\n/exit", label: "Hideout", enabled: true },
      { id: "2", key: "  Alt+H ", command: "  /kingsmarch ", label: "Kingsmarch", enabled: true },
      { id: "3", key: "", command: "/dnd", enabled: true },
      { id: "4", key: "F6", command: "   ", enabled: true },
    ]);

    expect(cleaned).toHaveLength(2);
    expect(cleaned[0].key).toBe("F5");
    expect(cleaned[0].command).toBe("/hideout");
    expect(cleaned[1].key).toBe("Alt+H");
    expect(cleaned[1].command).toBe("/kingsmarch");
  });
});
