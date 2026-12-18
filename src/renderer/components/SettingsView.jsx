import React, { useEffect, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Divider,
  FormControlLabel,
  IconButton,
  MenuItem,
  Paper,
  Slider,
  Stack,
  Switch,
  TextField,
  Typography,
} from "@mui/material";
import NotificationsActiveIcon from "@mui/icons-material/NotificationsActive";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import CloudUploadIcon from "@mui/icons-material/CloudUpload";
import CloudDownloadIcon from "@mui/icons-material/CloudDownload";
import AddIcon from "@mui/icons-material/Add";
import DeleteIcon from "@mui/icons-material/Delete";
import { SOUND_PRESETS } from "../sound.js";
import { DEFAULT_CHAT_HOTKEYS } from "../../shared/chatHotkeys.js";

export default function SettingsView({
  settings,
  setSettings,
  ignoredSellers = [],
  onUnignoreSeller,
  updateState = null,
  onNotify,
  onTestInAppAlert,
}) {
  const [resultsLimit, setResultsLimit] = useState(settings.resultsLimit ?? 100);
  const [contactEmail, setContactEmail] = useState(settings.contactEmail ?? "");
  const [newHotkeyKey, setNewHotkeyKey] = useState("");
  const [newHotkeyCmd, setNewHotkeyCmd] = useState("");
  const [newHotkeyLabel, setNewHotkeyLabel] = useState("");

  const chatHotkeys = Array.isArray(settings.chatHotkeys)
    ? settings.chatHotkeys
    : DEFAULT_CHAT_HOTKEYS;

  useEffect(() => {
    setResultsLimit(settings.resultsLimit ?? 100);
    setContactEmail(settings.contactEmail ?? "");
  }, [settings.resultsLimit, settings.contactEmail]);

  const patchSettings = async partial => {
    const updated = await window.poeApi.saveSettings(partial);
    setSettings(updated);
  };

  return (
    <Paper sx={{ p: 3, maxWidth: 680 }}>
      <Stack spacing={2.5}>
        <Alert severity="info">
          <b>Global Hotkeys (active only while PoE 1 or PoE 2 is focused):</b>
          <br />• <code>F5</code> — Instant <b>Teleport to Hideout</b> (<code>/hideout</code>) — customizable below.
          <br />• <code>Ctrl + D</code> — Auto-copies hovered item &amp; opens the <b>Floating Price Check Overlay</b> (<code>Esc</code> to close).
          <br />• <code>Ctrl + Shift + Space</code> — Instant <b>Travel to Hideout</b> (or Direct Whisper) on newest live hit.
        </Alert>

        <Typography variant="h6">In-Game Chat Hotkeys</Typography>
        <Typography variant="caption" color="text.secondary">
          1 keypress = 1 chat command (GGG ToS compliant). Automatically disabled when you Alt-Tab out of Path of Exile so <code>F5</code> still refreshes your browser.
        </Typography>

        <Stack spacing={1}>
          {chatHotkeys.map((hk, idx) => (
            <Stack
              key={hk.id || hk.key}
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{
                p: 1,
                borderRadius: 1,
                bgcolor: "rgba(255,255,255,0.03)",
                border: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <Switch
                size="small"
                checked={Boolean(hk.enabled)}
                onChange={e => {
                  const next = chatHotkeys.map((item, i) =>
                    i === idx ? { ...item, enabled: e.target.checked } : item
                  );
                  patchSettings({ chatHotkeys: next });
                }}
              />
              <Chip
                size="small"
                label={hk.key}
                color={hk.enabled ? "primary" : "default"}
                variant="outlined"
                sx={{ minWidth: 56, fontWeight: 700, fontFamily: "Consolas, monospace" }}
              />
              <Typography variant="body2" sx={{ fontFamily: "Consolas, monospace", minWidth: 110 }}>
                {hk.command}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ flexGrow: 1 }} noWrap>
                {hk.label}
              </Typography>
              <IconButton
                size="small"
                color="error"
                onClick={() => {
                  const next = chatHotkeys.filter((_, i) => i !== idx);
                  patchSettings({ chatHotkeys: next });
                  onNotify(`Removed hotkey ${hk.key}.`, "info");
                }}
              >
                <DeleteIcon fontSize="small" />
              </IconButton>
            </Stack>
          ))}

          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems="center">
            <TextField
              size="small"
              label="Key (e.g. F2, Alt+H)"
              value={newHotkeyKey}
              onChange={e => setNewHotkeyKey(e.target.value)}
              sx={{ width: 150 }}
            />
            <TextField
              size="small"
              label="Command (e.g. /kingsmarch)"
              value={newHotkeyCmd}
              onChange={e => setNewHotkeyCmd(e.target.value)}
              sx={{ flexGrow: 1 }}
            />
            <TextField
              size="small"
              label="Label"
              value={newHotkeyLabel}
              onChange={e => setNewHotkeyLabel(e.target.value)}
              sx={{ width: 140 }}
            />
            <Button
              size="small"
              variant="outlined"
              startIcon={<AddIcon />}
              disabled={!newHotkeyKey.trim() || !newHotkeyCmd.trim()}
              onClick={() => {
                const next = [
                  ...chatHotkeys,
                  {
                    id: String(Date.now()),
                    key: newHotkeyKey.trim(),
                    command: newHotkeyCmd.trim(),
                    label: newHotkeyLabel.trim() || newHotkeyCmd.trim(),
                    enabled: true,
                  },
                ];
                patchSettings({ chatHotkeys: next });
                setNewHotkeyKey("");
                setNewHotkeyCmd("");
                setNewHotkeyLabel("");
                onNotify("Added in-game chat hotkey.", "success");
              }}
            >
              Add
            </Button>
          </Stack>
        </Stack>

        <Divider />

        <Typography variant="h6">Performance &amp; Game Detection</Typography>

        <FormControlLabel
          control={
            <Switch
              checked={Boolean(settings.disableGpu)}
              onChange={e => {
                patchSettings({ disableGpu: e.target.checked });
                onNotify("Restart app to apply G-Sync / GPU Safe Mode.", "info");
              }}
            />
          }
          label="G-Sync / FreeSync Safe Mode (disables Chromium GPU acceleration to prevent PoE 2 FPS drops/stutter — restart required)"
        />

        <TextField
          select
          size="small"
          label="Price Check Game Detection"
          value={settings.gameDetectMode || "auto"}
          onChange={e => patchSettings({ gameDetectMode: e.target.value })}
        >
          <MenuItem value="auto">Auto-detect (Item text + Running PoE 1 / PoE 2 process)</MenuItem>
          <MenuItem value="manual">Manual (Always use top bar PoE 1 / PoE 2 selection)</MenuItem>
        </TextField>

        <Divider />

        <Typography variant="h6">In-App Notifications &amp; Sound (Auto-saved)</Typography>

        <FormControlLabel
          control={
            <Switch
              checked={Boolean(settings.inAppNotifications)}
              onChange={e =>
                patchSettings({ inAppNotifications: e.target.checked })
              }
            />
          }
          label="Show in-app alert popups (stays inside the app — won't fill Windows notification bar)"
        />

        <FormControlLabel
          control={
            <Switch
              checked={Boolean(settings.soundEnabled)}
              onChange={e => patchSettings({ soundEnabled: e.target.checked })}
            />
          }
          label="Play chime sound on new listing"
        />

        <TextField
          select
          size="small"
          label="Sound Style"
          value={settings.soundStyle || "marimba"}
          disabled={!settings.soundEnabled}
          onChange={e => patchSettings({ soundStyle: e.target.value })}
        >
          {Object.entries(SOUND_PRESETS).map(([key, preset]) => (
            <MenuItem key={key} value={key}>
              {preset.label}
            </MenuItem>
          ))}
        </TextField>

        <Box sx={{ px: 1 }}>
          <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
            Sound Volume: {settings.soundVolume}%
          </Typography>
          <Slider
            size="small"
            value={Number(settings.soundVolume) || 0}
            min={0}
            max={100}
            disabled={!settings.soundEnabled}
            onChange={(_e, val) =>
              setSettings(prev => ({ ...prev, soundVolume: val }))
            }
            onChangeCommitted={(_e, val) =>
              patchSettings({ soundVolume: val })
            }
          />
        </Box>

        <Stack direction="row" spacing={1.5}>
          <Button
            variant="outlined"
            startIcon={<VolumeUpIcon />}
            onClick={() =>
              onTestInAppAlert({
                soundEnabled: settings.soundEnabled,
                soundVolume: Number(settings.soundVolume) || 0,
                soundStyle: settings.soundStyle || "marimba",
                inAppNotifications: true,
              })
            }
          >
            Test In-App Alert + Sound
          </Button>
        </Stack>

        <Divider />

        <Typography variant="h6">Clipboard &amp; Windows OS Alerts</Typography>

        <FormControlLabel
          control={
            <Switch
              checked={Boolean(settings.copyWhisper)}
              onChange={e => patchSettings({ copyWhisper: e.target.checked })}
            />
          }
          label="Auto-copy whisper message to clipboard on new listing"
        />

        <FormControlLabel
          control={
            <Switch
              checked={Boolean(settings.windowsNotifications)}
              onChange={e =>
                patchSettings({ windowsNotifications: e.target.checked })
              }
            />
          }
          label="Also send Windows desktop toast notifications (off by default)"
        />

        <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5}>
          <TextField
            size="small"
            type="number"
            label="Max results history"
            value={resultsLimit}
            onChange={e => setResultsLimit(e.target.value)}
            onBlur={() => {
              patchSettings({ resultsLimit: Number(resultsLimit) || 100 });
              onNotify("History limit saved.", "success");
            }}
            sx={{ width: 200 }}
          />
          <TextField
            size="small"
            fullWidth
            label="Contact Email for User-Agent (optional)"
            placeholder="you@example.com"
            value={contactEmail}
            onChange={e => setContactEmail(e.target.value)}
            onBlur={() => {
              patchSettings({ contactEmail });
              onNotify("Contact email saved.", "success");
            }}
          />
        </Stack>

        {settings.windowsNotifications && (
          <Button
            variant="outlined"
            startIcon={<NotificationsActiveIcon />}
            onClick={() => window.poeApi.testNotification()}
            sx={{ alignSelf: "flex-start" }}
          >
            Test Windows Toast
          </Button>
        )}

        <Divider />

        <Typography variant="h6">Portable Data Folder (Google Drive / Any Folder)</Typography>
        <Typography variant="caption" color="text.secondary">
          Saves your PoE 1 &amp; PoE 2 searches, bookmark folders, ignore list, and settings to <code>exile-live-data.json</code> automatically (never saves your <code>POESESSID</code>).
        </Typography>
        <TextField
          size="small"
          label="Sync Folder Path"
          value={settings.dataSyncDir || "Not set (local AppData only)"}
          slotProps={{ input: { readOnly: true } }}
          fullWidth
        />
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button
            size="small"
            variant="contained"
            startIcon={<FolderOpenIcon />}
            onClick={async () => {
              const res = await window.poeApi.chooseDataFolder();
              if (res?.changed) {
                onNotify(
                  res.loadedExisting
                    ? `Loaded existing data from ${res.dataSyncDir}`
                    : `Now auto-saving to ${res.dataSyncDir}`,
                  "success"
                );
              }
            }}
          >
            Choose Folder
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<CloudUploadIcon />}
            disabled={!settings.dataSyncDir}
            onClick={async () => {
              try {
                const res = await window.poeApi.saveDataNow();
                onNotify(`Saved to ${res.path}`, "success");
              } catch (err) {
                onNotify(err.message || String(err), "error");
              }
            }}
          >
            Save Now
          </Button>
          <Button
            size="small"
            variant="outlined"
            startIcon={<CloudDownloadIcon />}
            disabled={!settings.dataSyncDir}
            onClick={async () => {
              try {
                await window.poeApi.fetchDataNow();
                onNotify("Fetched latest data from sync folder!", "success");
              } catch (err) {
                onNotify(err.message || String(err), "error");
              }
            }}
          >
            Fetch Now
          </Button>
          <Button
            size="small"
            variant="text"
            disabled={!settings.dataSyncDir}
            onClick={() => window.poeApi.openDataFolder()}
          >
            Open Folder
          </Button>
        </Stack>

        <Divider />

        <Typography variant="h6">App Updates (GitHub Releases)</Typography>
        <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" useFlexGap>
          <Chip
            size="small"
            label={`Current: v${updateState?.currentVersion || "2.0.0"}`}
            variant="outlined"
          />
          <Typography variant="caption" color="text.secondary">
            {updateState?.status === "checking" && "Checking GitHub Releases..."}
            {updateState?.status === "up-to-date" && "You are on the latest version."}
            {updateState?.status === "available" && `New version v${updateState.latestVersion} available!`}
            {updateState?.status === "downloading" && `Downloading update (${updateState.progress || 0}%)...`}
            {updateState?.status === "downloaded" && `v${updateState.latestVersion} ready — restart to install!`}
            {updateState?.status === "error" && `Update check error: ${updateState.error}`}
            {(!updateState?.status || updateState.status === "idle") && "Auto-checks github.com/HrithikkShinde/poe-kit on startup."}
          </Typography>
        </Stack>
        <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
          <Button
            size="small"
            variant="outlined"
            disabled={updateState?.status === "checking" || updateState?.status === "downloading"}
            onClick={async () => {
              const res = await window.poeApi.checkForUpdates();
              if (res?.status === "up-to-date") {
                onNotify("POE Kit is already up to date!", "success");
              } else if (res?.status === "available") {
                onNotify(`Update v${res.latestVersion} is available!`, "info");
              }
            }}
          >
            Check for Updates
          </Button>
          {updateState?.status === "available" && (
            <Button
              size="small"
              variant="contained"
              color="success"
              onClick={() => window.poeApi.downloadUpdate()}
            >
              {updateState.canSelfInstall
                ? `Download v${updateState.latestVersion}`
                : `Download v${updateState.latestVersion} from GitHub`}
            </Button>
          )}
          {updateState?.status === "downloaded" && (
            <Button
              size="small"
              variant="contained"
              color="warning"
              onClick={() => window.poeApi.installUpdate()}
            >
              Restart &amp; Install v{updateState.latestVersion}
            </Button>
          )}
        </Stack>

        <Divider />

        <Typography variant="h6">Ignored Sellers (Price-Fixers)</Typography>
        {ignoredSellers.length === 0 ? (
          <Typography variant="caption" color="text.secondary">
            No ignored sellers. Click the Person-Off icon on any Live Feed card to permanently hide listings from a price-fixer.
          </Typography>
        ) : (
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            {ignoredSellers.map(seller => (
              <Chip
                key={seller}
                size="small"
                label={seller}
                color="warning"
                variant="outlined"
                onDelete={() => onUnignoreSeller && onUnignoreSeller(seller)}
              />
            ))}
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
