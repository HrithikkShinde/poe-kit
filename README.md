# POE Kit (Path of Exile 1 & Path of Exile 2)

Lightweight, zero-bloat desktop companion for **Path of Exile 1** and **Path of Exile 2** — combining **Live Search Sniping**, **Better Trading Bookmarks**, **Chrome-only Session Sync**, **Portable Cloud Sync**, **`Ctrl + D` Floating Price Check & Market Predictor**, and **In-Game Chat Hotkeys (`F5` → `/hideout`)**.

## Key Features
- **Separate PoE 1 & PoE 2 Workspaces:** Dedicated Gold (PoE 1) and Cyan (PoE 2) themes, league auto-detection, and official currency orb icons.
- **2026 PoE 2 & PoE 1 Live Search Engine:**
  - Supports GGG stateless `H4sI...` gzipped trade URLs, single-JWT live pushes, PoE 2 object mods (`P*`/`S*` tiers, `runeMods`, `desecratedMods`), open Prefix/Suffix counts, gold fees, and 1-click **Travel to Hideout** (`hideout_token`) or **Direct Whisper**.
- **Awakened / PoE Overlay II-Style `Ctrl + D` Floating Overlay:**
  - Powered by a tiny native Rust Win32 helper (`exile-win32-helper.exe`) that detects whether PoE 1 or PoE 2 is focused and sends `Ctrl + Alt + C` cleanly.
  - Official GGG base-type resolver (handles Magic Tablets/Waystones), Weapon DPS & Waystone danger warnings, interactive `min`/`max` property & mod filters, live Currency/Status/Time toolbar, Market-Backed Price Predictor + Histogram + "What Drives The Price", and 1-click **Track Live**.
- **In-Game Chat Hotkeys (GGG ToS Compliant):**
  - `F5` → `/hideout` (enabled by default), plus customizable `/leave`, `/dnd`, `/exit`, or any `/command` — active **only** while PoE 1 or PoE 2 is focused.
- **100% Chrome-Only Auth:** Syncs `POESESSID` & `cf_clearance` locally via the included Manifest V3 Chrome extension (`chrome-extension/`) over `127.0.0.1:49152` — never asks for your Steam/PoE password inside an embedded browser.
- **Portable Folder / Google Drive Sync:** Atomically syncs searches, bookmark folders, ignore list, hotkeys, and settings (strictly excluding secrets) to any folder.
- **Auto-Updates:** Checks GitHub Releases automatically and supports 1-click updates on installed Windows builds.

## Development
```bash
npm install
npm run build
npm test
npm start
```

### Build Native Win32 Helper (Rust)
```bash
cd win32-helper
cargo build --release
```

### Release a New Version (Triggers GitHub Actions `.exe` Build)
```bash
npm version patch   # or minor / major
git push origin main --follow-tags
```
