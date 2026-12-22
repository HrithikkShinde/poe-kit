import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CssBaseline,
  Drawer,
  IconButton,
  Paper,
  Snackbar,
  Stack,
  ThemeProvider,
  Tooltip,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import SendIcon from "@mui/icons-material/Send";
import HomeIcon from "@mui/icons-material/Home";
import TopBar from "./components/TopBar.jsx";
import SearchSidebar from "./components/SearchSidebar.jsx";
import LiveFeedPane from "./components/LiveFeedPane.jsx";
import BookmarksView from "./components/BookmarksView.jsx";
import PriceCheckView from "./components/PriceCheckView.jsx";
import AccountView from "./components/AccountView.jsx";
import SettingsView from "./components/SettingsView.jsx";
import LogsDrawer from "./components/LogsDrawer.jsx";
import PriceBadge from "./components/PriceBadge.jsx";
import { playAlertChime } from "./sound.js";
import { createGameTheme, getRarityColor } from "./theme.js";

const MAX_VISIBLE_ALERTS = 3;
const ALERT_AUTO_DISMISS_MS = 8500;

export default function App() {
  const [activeGame, setActiveGame] = useState("poe2");
  const [activeView, setActiveView] = useState("live"); // "live" | "bookmarks" | "pricecheck"
  const [incomingPriceCheck, setIncomingPriceCheck] = useState(null);
  const [selectedSearchName, setSelectedSearchName] = useState(null);
  const [activeDrawer, setActiveDrawer] = useState(null); // null | "account" | "settings" | "logs"
  const [sockets, setSockets] = useState([]);
  const [results, setResults] = useState([]);
  const [bookmarkFolders, setBookmarkFolders] = useState([]);
  const [ignoredSellers, setIgnoredSellers] = useState([]);
  const [diagnosticLogs, setDiagnosticLogs] = useState([]);
  const [listingAlerts, setListingAlerts] = useState([]);
  const [latestLeagues, setLatestLeagues] = useState({ poe1: "", poe2: "" });
  const [dismissedLeagueBanner, setDismissedLeagueBanner] = useState({});
  const [settings, setSettings] = useState({
    copyWhisper: true,
    inAppNotifications: true,
    soundEnabled: true,
    soundVolume: 50,
    soundStyle: "marimba",
    alwaysOnTop: false,
    activeGame: "poe2",
    windowsNotifications: false,
    resultsLimit: 100,
    notificationIntervalMs: 5000,
    contactEmail: "",
  });
  const [auth, setAuth] = useState({
    hasSession: false,
    hasCfClearance: false,
    sessionPreview: "",
    cfPreview: "",
    userAgent: "",
  });
  const [rateLimit, setRateLimit] = useState({ poe1: false, poe2: false });
  const [currencyMaps, setCurrencyMaps] = useState({ poe1: {}, poe2: {} });
  const [updateState, setUpdateState] = useState({
    status: "idle",
    currentVersion: "2.0.0",
    latestVersion: "2.0.0",
    progress: 0,
    canSelfInstall: false,
  });
  const [toast, setToast] = useState({ open: false, message: "", severity: "info" });

  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const theme = useMemo(() => createGameTheme(activeGame), [activeGame]);

  const showToast = (message, severity = "info") => {
    setToast({ open: true, message, severity });
  };

  const dismissAlert = alertId => {
    setListingAlerts(prev => prev.filter(a => a.id !== alertId));
  };

  const triggerInAppListingAlert = (item, overrides = null) => {
    const currentSettings = overrides
      ? { ...settingsRef.current, ...overrides }
      : settingsRef.current;

    const searchSound = item.searchSoundStyle || "default";
    if (currentSettings.soundEnabled && searchSound !== "silent") {
      const styleToPlay =
        searchSound === "default" ? currentSettings.soundStyle : searchSound;
      playAlertChime(currentSettings.soundVolume, styleToPlay);
    }

    if (!currentSettings.inAppNotifications) return;

    const alertId = item.id || String(Date.now() + Math.random());
    const alertObj = { ...item, id: alertId };
    setListingAlerts(prev => [alertObj, ...prev].slice(0, MAX_VISIBLE_ALERTS));
    setTimeout(() => dismissAlert(alertId), ALERT_AUTO_DISMISS_MS);
  };

  useEffect(() => {
    window.poeApi.getState().then(state => {
      setSockets(state.sockets || []);
      setResults(state.results || []);
      setBookmarkFolders(state.bookmarkFolders || []);
      setIgnoredSellers(state.ignoredSellers || []);
      setDiagnosticLogs(state.diagnosticLogs || []);
      if (state.settings) {
        setSettings(state.settings);
        if (state.settings.activeGame === "poe1" || state.settings.activeGame === "poe2") {
          setActiveGame(state.settings.activeGame);
        }
      }
      if (state.auth) setAuth(state.auth);
      if (state.updateState) {
        setUpdateState(state.updateState);
      } else if (state.appVersion) {
        setUpdateState(prev => ({
          ...prev,
          currentVersion: state.appVersion,
          latestVersion: state.appVersion,
        }));
      }
    });

    Promise.all([
      window.poeApi.getCurrencies("poe1").catch(() => ({})),
      window.poeApi.getCurrencies("poe2").catch(() => ({})),
    ]).then(([poe1Map, poe2Map]) => {
      setCurrencyMaps({ poe1: poe1Map || {}, poe2: poe2Map || {} });
    });

    // Auto-detect active challenge leagues for PoE 1 & PoE 2
    Promise.all([
      window.poeApi.getLeagues("poe1").catch(() => []),
      window.poeApi.getLeagues("poe2").catch(() => []),
    ]).then(([l1, l2]) => {
      const pickMain = list => {
        if (!Array.isArray(list) || list.length === 0) return "";
        const challenge = list.find(
          l =>
            l?.id &&
            !/^(standard|hardcore|ssf|ruthless)/i.test(l.id) &&
            !/hardcore/i.test(l.id)
        );
        return challenge?.id || list[0]?.id || "";
      };
      setLatestLeagues({ poe1: pickMain(l1), poe2: pickMain(l2) });
    });

    const unsubSocket = window.poeApi.onSocketState(update => {
      setSockets(prev =>
        prev.map(s => (s.id === update.id ? { ...s, ...update } : s))
      );
    });
    const unsubResults = window.poeApi.onResultsUpdate(nextResults => {
      setResults(nextResults);
    });
    const unsubListing = window.poeApi.onNewListing(item => {
      triggerInAppListingAlert(item);
    });
    const unsubDiag = window.poeApi.onDiagnosticLog(entry => {
      setDiagnosticLogs(prev => [entry, ...prev].slice(0, 100));
    });
    const unsubRate = window.poeApi.onRateLimit(({ game, isLimited }) => {
      setRateLimit(prev => ({ ...prev, [game]: isLimited }));
    });
    const unsubError = window.poeApi.onError(msg => {
      showToast(msg, "error");
    });
    const unsubAuth = window.poeApi.onAuthUpdated(nextAuth => {
      setAuth(nextAuth);
      showToast("Path of Exile session updated!", "success");
    });
    const unsubData = window.poeApi.onDataSynced(payload => {
      if (Array.isArray(payload?.sockets)) setSockets(payload.sockets);
      if (Array.isArray(payload?.bookmarkFolders)) setBookmarkFolders(payload.bookmarkFolders);
      if (Array.isArray(payload?.ignoredSellers)) setIgnoredSellers(payload.ignoredSellers);
      if (payload?.settings) setSettings(payload.settings);
    });
    const unsubPriceCheck = window.poeApi.onPriceCheckTriggered(payload => {
      setActiveView("pricecheck");
      setIncomingPriceCheck(payload);
    });
    const unsubUpdate = window.poeApi.onUpdateStatus(next => {
      if (next) setUpdateState(next);
    });

    return () => {
      unsubSocket();
      unsubResults();
      unsubListing();
      unsubDiag();
      unsubRate();
      unsubError();
      unsubAuth();
      unsubData();
      unsubPriceCheck();
      unsubUpdate();
    };
  }, []);

  const handleSelectGame = async nextGame => {
    setActiveGame(nextGame);
    setSelectedSearchName(null);
    const updated = await window.poeApi.saveSettings({ activeGame: nextGame });
    setSettings(updated);
  };

  const handleToggleMute = async () => {
    const nextEnabled = !settings.soundEnabled;
    const updated = await window.poeApi.saveSettings({
      soundEnabled: nextEnabled,
    });
    setSettings(updated);
    if (nextEnabled) {
      playAlertChime(updated.soundVolume, updated.soundStyle);
    }
  };

  const handleTogglePin = async () => {
    const nextPinned = !settings.alwaysOnTop;
    const applied = await window.poeApi.setAlwaysOnTop(nextPinned);
    setSettings(prev => ({ ...prev, alwaysOnTop: applied }));
    showToast(
      applied ? "Window pinned Always on Top." : "Window unpinned.",
      "info"
    );
  };

  const handleIgnoreSeller = async seller => {
    const updated = await window.poeApi.ignoreSeller(seller);
    setIgnoredSellers(updated);
    showToast(`Ignored price-fixer "${seller}".`, "warning");
  };

  const handleUnignoreSeller = async seller => {
    const updated = await window.poeApi.unignoreSeller(seller);
    setIgnoredSellers(updated);
    showToast(`Unignored "${seller}".`, "info");
  };

  const handleOpenTradeInChrome = () => {
    const url =
      activeGame === "poe2"
        ? "https://www.pathofexile.com/trade2/search/poe2"
        : "https://www.pathofexile.com/trade/search";
    window.poeApi.openExternal(url);
  };

  const gameSockets = useMemo(
    () => sockets.filter(s => s.game === activeGame),
    [sockets, activeGame]
  );

  const gameResults = useMemo(
    () => results.filter(r => r.game === activeGame),
    [results, activeGame]
  );

  const gameBookmarkCount = useMemo(
    () =>
      bookmarkFolders
        .filter(f => f.game === activeGame)
        .reduce((acc, f) => acc + (f.bookmarks?.length || 0), 0),
    [bookmarkFolders, activeGame]
  );

  // Detect if user's searches for activeGame are on an older non-Standard league
  const detectedNewLeague = useMemo(() => {
    const newest = latestLeagues[activeGame];
    if (!newest || dismissedLeagueBanner[activeGame]) return null;
    const outdated = gameSockets.some(
      s =>
        s.league &&
        s.league !== newest &&
        !/^(standard|hardcore)/i.test(s.league)
    );
    return outdated ? newest : null;
  }, [latestLeagues, activeGame, gameSockets, dismissedLeagueBanner]);

  const poe1LiveCount = sockets.filter(
    s => s.game === "poe1" && s.isConnected
  ).length;
  const poe2LiveCount = sockets.filter(
    s => s.game === "poe2" && s.isConnected
  ).length;
  const hasErrors = gameSockets.some(
    s => !s.paused && (s.status === "error" || s.status === "retrying")
  );

  const drawerTitle =
    activeDrawer === "account"
      ? "Path of Exile Account"
      : activeDrawer === "settings"
        ? "Settings & Audio"
        : activeDrawer === "logs"
          ? "Live Connection Logs"
          : "";

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ height: "100vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
        <TopBar
          activeGame={activeGame}
          onSelectGame={handleSelectGame}
          activeView={activeView}
          onSelectView={setActiveView}
          onOpenTradeInChrome={handleOpenTradeInChrome}
          poe1LiveCount={poe1LiveCount}
          poe2LiveCount={poe2LiveCount}
          bookmarkCount={gameBookmarkCount}
          isRateLimited={Boolean(rateLimit[activeGame])}
          alwaysOnTop={Boolean(settings.alwaysOnTop)}
          onTogglePin={handleTogglePin}
          soundEnabled={Boolean(settings.soundEnabled)}
          onToggleMute={handleToggleMute}
          hasErrors={hasErrors}
          auth={auth}
          updateState={updateState}
          onDownloadUpdate={() => window.poeApi.downloadUpdate()}
          onInstallUpdate={() => window.poeApi.installUpdate()}
          onOpenDrawer={drawer => setActiveDrawer(drawer)}
        />

        {!auth.hasSession && (
          <Alert
            severity="warning"
            sx={{ borderRadius: 0, py: 0.4 }}
            action={
              <Stack direction="row" spacing={1}>
                <Chip
                  size="small"
                  label="Open Trade in Chrome"
                  color="primary"
                  onClick={handleOpenTradeInChrome}
                />
                <Chip
                  size="small"
                  label="Account Setup"
                  variant="outlined"
                  onClick={() => setActiveDrawer("account")}
                />
              </Stack>
            }
          >
            Not signed in — open <b>pathofexile.com</b> in Chrome (with our extension loaded) to auto-sync your session safely.
          </Alert>
        )}

        {detectedNewLeague && (
          <Alert
            severity="info"
            sx={{ borderRadius: 0, py: 0.4 }}
            onClose={() =>
              setDismissedLeagueBanner(prev => ({ ...prev, [activeGame]: true }))
            }
            action={
              <Button
                size="small"
                color="inherit"
                onClick={async () => {
                  const updated = await window.poeApi.updateLeague({
                    game: activeGame,
                    league: detectedNewLeague,
                  });
                  setSockets(updated);
                  showToast(
                    `Migrated all ${activeGame.toUpperCase()} searches to ${detectedNewLeague}!`,
                    "success"
                  );
                }}
              >
                Migrate All to {detectedNewLeague}
              </Button>
            }
          >
            New {activeGame === "poe2" ? "PoE 2" : "PoE 1"} league detected: <b>{detectedNewLeague}</b>
          </Alert>
        )}

        {/* Main Workspace Views */}
        {activeView === "live" && (
          <Box sx={{ flexGrow: 1, display: "flex", minHeight: 0, overflow: "hidden" }}>
            <SearchSidebar
              activeGame={activeGame}
              totalSocketCount={sockets.length}
              gameSockets={gameSockets}
              selectedSearchName={selectedSearchName}
              onSelectSearchName={setSelectedSearchName}
              setSockets={setSockets}
              onSwitchGame={handleSelectGame}
              onOpenLogs={() => setActiveDrawer("logs")}
              onNotify={showToast}
            />

            <LiveFeedPane
              activeGame={activeGame}
              gameResults={gameResults}
              currencyMap={currencyMaps[activeGame] || {}}
              selectedSearchName={selectedSearchName}
              onClearSearchFilter={() => setSelectedSearchName(null)}
              setResults={setResults}
              onIgnoreSeller={handleIgnoreSeller}
              onEstimateItem={item => {
                setActiveView("pricecheck");
                setIncomingPriceCheck({
                  liveListing: item,
                  preferredGame: item.game || activeGame,
                });
              }}
              onNotify={showToast}
            />
          </Box>
        )}

        {activeView === "bookmarks" && (
          <BookmarksView
            activeGame={activeGame}
            currentLeague={latestLeagues[activeGame] || "Standard"}
            bookmarkFolders={bookmarkFolders}
            setBookmarkFolders={setBookmarkFolders}
            sockets={sockets}
            setSockets={setSockets}
            onBackupRestored={res => {
              setSockets(res.sockets || []);
              setBookmarkFolders(res.bookmarkFolders || []);
              setIgnoredSellers(res.ignoredSellers || []);
            }}
            onNotify={showToast}
          />
        )}

        {activeView === "pricecheck" && (
          <PriceCheckView
            activeGame={activeGame}
            currentLeague={latestLeagues[activeGame] || "Standard"}
            currencyMap={currencyMaps[activeGame] || {}}
            incomingCheck={incomingPriceCheck}
            onClearIncoming={() => setIncomingPriceCheck(null)}
            onSwitchGame={handleSelectGame}
            onNotify={showToast}
          />
        )}

        {/* Slide-Over Drawer for Account, Settings & Live Logs */}
        <Drawer
          anchor="right"
          open={Boolean(activeDrawer)}
          onClose={() => setActiveDrawer(null)}
          PaperProps={{
            sx: {
              width: { xs: "100%", sm: 540 },
              bgcolor: "background.default",
              borderLeft: "1px solid rgba(255, 255, 255, 0.1)",
              display: "flex",
              flexDirection: "column",
            },
          }}
        >
          <Box
            sx={{
              px: 2.5,
              py: 1.75,
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              {drawerTitle}
            </Typography>
            <IconButton size="small" onClick={() => setActiveDrawer(null)}>
              <CloseIcon fontSize="small" />
            </IconButton>
          </Box>

          <Box sx={{ p: 2.5, flexGrow: 1, overflowY: "auto" }}>
            {activeDrawer === "account" && (
              <AccountView auth={auth} setAuth={setAuth} onNotify={showToast} />
            )}
            {activeDrawer === "settings" && (
              <SettingsView
                settings={settings}
                setSettings={setSettings}
                ignoredSellers={ignoredSellers}
                onUnignoreSeller={handleUnignoreSeller}
                updateState={updateState}
                onNotify={showToast}
                onTestInAppAlert={previewOverrides =>
                  triggerInAppListingAlert(
                    {
                      id: `test-${Date.now()}`,
                      game: activeGame,
                      searchName: "Test Alert",
                      itemTitle:
                        activeGame === "poe2"
                          ? "Ingenuity Utility Belt"
                          : "Mageblood Heavy Belt",
                      frameType: 3,
                      ilvl: 82,
                      goldFee: activeGame === "poe2" ? 2488 : null,
                      price: activeGame === "poe2" ? "2 divine" : "180 divine",
                      seller: "TestSeller",
                      mods: ["+78% increased bonuses gained from Equipped Rings"],
                      whisperMessage: "@TestSeller Hi, I would like to buy your item",
                      isAsyncTrade: activeGame === "poe2",
                    },
                    previewOverrides
                  )
                }
              />
            )}
            {activeDrawer === "logs" && (
              <LogsDrawer
                diagnosticLogs={diagnosticLogs}
                setDiagnosticLogs={setDiagnosticLogs}
                onNotify={showToast}
              />
            )}
          </Box>
        </Drawer>

        {/* Stacked In-App Live Listing Alerts */}
        {listingAlerts.length > 0 && (
          <Stack
            spacing={1}
            sx={{
              position: "fixed",
              bottom: 18,
              right: 18,
              zIndex: 1400,
              width: 390,
              maxWidth: "calc(100vw - 36px)",
            }}
          >
            {listingAlerts.map(alert => (
              <Paper
                key={alert.id}
                elevation={8}
                onClick={() => {
                  if (alert.hideoutToken) {
                    window.poeApi
                      .travelToHideout({ game: alert.game, token: alert.hideoutToken })
                      .then(() => showToast(`Traveling to ${alert.seller || "seller"}'s hideout...`, "success"))
                      .catch(e => showToast(e.message || String(e), "error"));
                  } else if (alert.whisperToken) {
                    window.poeApi
                      .sendDirectWhisper({ game: alert.game, token: alert.whisperToken })
                      .then(() => showToast(`Direct whisper sent to ${alert.seller || "seller"}.`, "success"))
                      .catch(e => showToast(e.message || String(e), "error"));
                  } else if (alert.whisperMessage) {
                    window.poeApi.copyToClipboard(alert.whisperMessage);
                    showToast("Whisper copied.", "success");
                  }
                }}
                sx={{
                  p: 1.5,
                  cursor: "pointer",
                  borderLeft: `4px solid ${getRarityColor(alert.frameType)}`,
                  bgcolor: "#181d2b",
                  boxShadow: "0 12px 32px rgba(0,0,0,0.6)",
                  transitionProperty: "background-color, transform",
                  transitionDuration: "130ms",
                  "&:hover": { bgcolor: "#21283b", transform: "translateY(-1px)" },
                }}
              >
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={1}>
                  <Box sx={{ minWidth: 0 }}>
                    <Stack direction="row" spacing={0.75} alignItems="center" mb={0.35} flexWrap="wrap">
                      <Chip
                        size="small"
                        label={alert.game === "poe2" ? "PoE 2" : "PoE 1"}
                        color={alert.game === "poe2" ? "info" : "warning"}
                        sx={{ height: 18, fontSize: 10 }}
                      />
                      {alert.hideoutToken && (
                        <Chip
                          size="small"
                          label="Click to Travel"
                          color="info"
                          variant="outlined"
                          sx={{ height: 18, fontSize: 10 }}
                        />
                      )}
                      <Typography variant="caption" color="text.secondary" noWrap>
                        {alert.searchName}
                      </Typography>
                    </Stack>
                    <Typography
                      variant="body2"
                      sx={{ fontWeight: 700, color: getRarityColor(alert.frameType), mb: 0.5 }}
                      noWrap
                    >
                      {alert.itemTitle}
                    </Typography>
                    <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                      <PriceBadge
                        item={alert}
                        currencyMap={currencyMaps[alert.game] || {}}
                        compact
                      />
                      {alert.goldFee && (
                        <Typography
                          variant="caption"
                          sx={{ color: "#d4a853", fontVariantNumeric: "tabular-nums" }}
                        >
                          {alert.goldFee.toLocaleString()}g
                        </Typography>
                      )}
                      {alert.seller && (
                        <Typography variant="caption" color="text.secondary" noWrap>
                          {alert.seller}
                        </Typography>
                      )}
                    </Stack>
                  </Box>

                  <Stack direction="row" spacing={0.25} alignItems="center" onClick={e => e.stopPropagation()}>
                    {alert.hideoutToken && (
                      <Tooltip title="Travel to Hideout">
                        <IconButton
                          size="small"
                          color="info"
                          onClick={() =>
                            window.poeApi
                              .travelToHideout({ game: alert.game, token: alert.hideoutToken })
                              .then(() => showToast("Hideout travel requested.", "success"))
                              .catch(e => showToast(e.message || String(e), "error"))
                          }
                        >
                          <HomeIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    {alert.whisperToken && (
                      <Tooltip title="Direct Whisper">
                        <IconButton
                          size="small"
                          color="primary"
                          onClick={() =>
                            window.poeApi
                              .sendDirectWhisper({ game: alert.game, token: alert.whisperToken })
                              .then(() => showToast("Direct whisper sent.", "success"))
                              .catch(e => showToast(e.message || String(e), "error"))
                          }
                        >
                          <SendIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    {alert.whisperMessage && (
                      <Tooltip title="Copy Whisper">
                        <IconButton
                          size="small"
                          onClick={() => {
                            window.poeApi.copyToClipboard(alert.whisperMessage);
                            showToast("Whisper copied.", "success");
                          }}
                        >
                          <ContentCopyIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    )}
                    <IconButton size="small" onClick={() => dismissAlert(alert.id)}>
                      <CloseIcon fontSize="small" />
                    </IconButton>
                  </Stack>
                </Stack>
              </Paper>
            ))}
          </Stack>
        )}

        {/* Bottom Consumer Status Bar */}
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{
            height: 26,
            px: 2,
            bgcolor: activeGame === "poe2" ? "#090d14" : "#100e14",
            borderTop: "1px solid rgba(255, 255, 255, 0.07)",
            flexShrink: 0,
          }}
        >
          <Stack direction="row" spacing={1.5} alignItems="center">
            <Typography variant="caption" sx={{ fontSize: 11, color: "primary.main", fontWeight: 700 }}>
              {activeGame === "poe2" ? "Path of Exile 2" : "Path of Exile 1"}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
              League: <b>{latestLeagues[activeGame] || "Standard"}</b>
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
              • In-Game Overlay: <b>Ctrl + D</b>
            </Typography>
          </Stack>
          <Stack direction="row" spacing={1.5} alignItems="center">
            {updateState?.status === "available" && (
              <Chip
                size="small"
                color="success"
                label={`Update v${updateState.latestVersion}`}
                onClick={() => window.poeApi.downloadUpdate()}
                sx={{ height: 18, fontSize: 10, fontWeight: 700, cursor: "pointer" }}
              />
            )}
            {updateState?.status === "downloaded" && (
              <Chip
                size="small"
                color="warning"
                label={`Restart to Install v${updateState.latestVersion}`}
                onClick={() => window.poeApi.installUpdate()}
                sx={{ height: 18, fontSize: 10, fontWeight: 700, cursor: "pointer" }}
              />
            )}
            <Typography
              variant="caption"
              color="text.secondary"
              sx={{ fontSize: 11, cursor: "pointer" }}
              onClick={() => {
                window.poeApi.checkForUpdates();
                showToast("Checking GitHub for updates...", "info");
              }}
            >
              v{updateState?.currentVersion || "2.0.0"}
            </Typography>
            <Typography variant="caption" sx={{ fontSize: 11, color: auth.hasSession ? "#4ade80" : "#fbbf24" }}>
              {auth.hasSession ? "● Chrome Session Synced" : "● Session Not Synced"}
            </Typography>
            <Typography variant="caption" color="text.secondary" sx={{ fontSize: 11 }}>
              Bridge :49152
            </Typography>
          </Stack>
        </Stack>

        <Snackbar
          open={toast.open}
          autoHideDuration={3500}
          onClose={() => setToast(prev => ({ ...prev, open: false }))}
          anchorOrigin={{ vertical: "bottom", horizontal: "left" }}
        >
          <Alert
            severity={toast.severity}
            onClose={() => setToast(prev => ({ ...prev, open: false }))}
            variant="filled"
          >
            {toast.message}
          </Alert>
        </Snackbar>
      </Box>
    </ThemeProvider>
  );
}
