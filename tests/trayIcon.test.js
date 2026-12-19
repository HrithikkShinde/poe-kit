import { describe, it, expect } from "vitest";
import { createTrayIconPngBuffer } from "../src/main/trayIcon.js";

describe("trayIcon", () => {
  it("generates a valid 32x32 PNG buffer with PNG signature and IHDR chunk", () => {
    const buf = createTrayIconPngBuffer(32);
    expect(Buffer.isBuffer(buf)).toBe(true);
    expect(buf.length).toBeGreaterThan(100);
    // PNG magic bytes: 89 50 4E 47 0D 0A 1A 0A
    expect(buf.subarray(0, 8)).toEqual(
      Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    );
    // IHDR width & height at offset 16..24
    expect(buf.readUInt32BE(16)).toBe(32);
    expect(buf.readUInt32BE(20)).toBe(32);
  });
});
