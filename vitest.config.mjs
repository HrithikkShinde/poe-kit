import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["tests/**/*.test.js"],
    coverage: {
      provider: "v8",
      include: ["src/shared/**/*.js", "src/main/**/*.js"],
      exclude: [
        "src/main/main.js",
        "src/main/preload.js",
        "src/main/authWindow.js",
        "src/main/overlayWindow.js",
        "src/main/win32Bridge.js",
        "src/main/gameDetector.js",
      ],
      reporter: ["text", "text-summary"],
    },
  },
});
