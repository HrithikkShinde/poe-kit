// electron-builder config for POE Kit (NSIS Installer + Portable + GitHub Auto-Update)
const config = {
  productName: "POE Kit",
  appId: "com.poekit.app",
  publish: [
    {
      provider: "github",
      owner: "HrithikkShinde",
      repo: "poe-kit",
      releaseType: "release",
    },
  ],
  files: [
    "dist-electron/**/*",
    "dist-renderer/**/*",
    "chrome-extension/**/*",
    "package.json",
  ],
  extraResources: [
    {
      from: "win32-helper/target/release/exile-win32-helper.exe",
      to: "exile-win32-helper.exe",
    },
  ],
  win: {
    target: [
      { target: "nsis", arch: ["x64"] },
      { target: "portable", arch: ["x64"] },
    ],
  },
  nsis: {
    oneClick: false,
    allowToChangeInstallationDirectory: true,
    createDesktopShortcut: true,
    createStartMenuShortcut: true,
    artifactName: "POE-Kit-Setup-${version}.${ext}",
  },
  portable: {
    artifactName: "POE-Kit-${version}-portable.${ext}",
  },
  directories: {
    output: "release",
  },
};

module.exports = config;
