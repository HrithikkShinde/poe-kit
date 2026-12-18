import esbuild from "esbuild";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const sharedConfig = {
  bundle: true,
  platform: "node",
  target: "node20",
  format: "cjs",
  external: ["electron", "electron-updater"],
  sourcemap: true,
};

await Promise.all([
  esbuild.build({
    ...sharedConfig,
    entryPoints: [path.join(root, "src/main/main.js")],
    outfile: path.join(root, "dist-electron/main.cjs"),
  }),
  esbuild.build({
    ...sharedConfig,
    entryPoints: [path.join(root, "src/main/preload.js")],
    outfile: path.join(root, "dist-electron/preload.cjs"),
  }),
]);
