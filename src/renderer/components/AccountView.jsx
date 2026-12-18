import React, { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Chip,
  Divider,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import SaveIcon from "@mui/icons-material/Save";
import LogoutIcon from "@mui/icons-material/Logout";

export default function AccountView({ auth, setAuth, onNotify }) {
  const [poeSessionId, setPoeSessionId] = useState("");
  const [cfClearance, setCfClearance] = useState("");
  const [userAgent, setUserAgent] = useState(auth.userAgent || "");

  useEffect(() => {
    setUserAgent(auth.userAgent || "");
  }, [auth.userAgent]);

  const handleSaveManual = async e => {
    e.preventDefault();
    const updated = await window.poeApi.saveCredentials({
      poeSessionId,
      cfClearance,
      userAgent,
    });
    setAuth(updated);
    setPoeSessionId("");
    setCfClearance("");
    onNotify("Credentials saved and reconnecting searches.", "success");
  };

  const handleClear = async () => {
    const updated = await window.poeApi.clearCredentials();
    setAuth(updated);
    setPoeSessionId("");
    setCfClearance("");
    onNotify("Session cleared and live searches disconnected.", "info");
  };

  return (
    <Stack spacing={2.5} maxWidth={760}>
      <Paper sx={{ p: 3 }}>
        <Stack spacing={2}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
            <Typography variant="h6">Path of Exile Account (Chrome Sync)</Typography>
            <Stack direction="row" spacing={1}>
              <Chip
                size="small"
                label={auth.hasSession ? `POESESSID ${auth.sessionPreview}` : "POESESSID Missing"}
                color={auth.hasSession ? "success" : "error"}
              />
              <Chip
                size="small"
                label={auth.hasCfClearance ? `cf_clearance ${auth.cfPreview}` : "No cf_clearance"}
                color={auth.hasCfClearance ? "success" : "default"}
                variant="outlined"
              />
            </Stack>
          </Stack>

          <Alert severity="success">
            <b>Safe Chrome-Only Login (No Steam/PoE password inside this app):</b>
            <br />
            1. Load the <code>chrome-extension</code> folder in <code>chrome://extensions</code> (Developer mode ON).
            <br />
            2. Whenever you open <b>pathofexile.com</b> in Chrome, the extension <b>automatically syncs</b> your session &amp; Cloudflare cookie locally via <code>127.0.0.1:49152</code>.
            <br />
            3. Click the extension icon on any PoE 1 / PoE 2 trade search tab in Chrome to <b>+ Track Live</b> or <b>★ Save Bookmark</b> directly.
          </Alert>

          <Stack direction="row" spacing={1.5} flexWrap="wrap" useFlexGap>
            <Button
              variant="contained"
              startIcon={<OpenInNewIcon />}
              onClick={() => window.poeApi.openChromeLogin()}
            >
              Open pathofexile.com in Chrome
            </Button>
            <Button
              variant="outlined"
              startIcon={<FolderOpenIcon />}
              onClick={() => window.poeApi.openExtensionFolder()}
            >
              Open Extension Folder
            </Button>
            {auth.hasSession && (
              <Button
                variant="outlined"
                color="error"
                startIcon={<LogoutIcon />}
                onClick={handleClear}
              >
                Sign Out
              </Button>
            )}
          </Stack>

          <Divider sx={{ my: 1 }}>Or update manually</Divider>

          <Stack component="form" spacing={2} onSubmit={handleSaveManual}>
            <TextField
              size="small"
              label="New POESESSID (leave blank to keep current)"
              placeholder={auth.hasSession ? `Saved (${auth.sessionPreview})` : "Paste POESESSID"}
              type="password"
              value={poeSessionId}
              onChange={e => setPoeSessionId(e.target.value)}
              fullWidth
            />
            <TextField
              size="small"
              label="New cf_clearance (optional)"
              placeholder={auth.hasCfClearance ? `Saved (${auth.cfPreview})` : "Paste cf_clearance"}
              type="password"
              value={cfClearance}
              onChange={e => setCfClearance(e.target.value)}
              fullWidth
            />
            <TextField
              size="small"
              label="User-Agent (must match Chrome)"
              value={userAgent}
              onChange={e => setUserAgent(e.target.value)}
              fullWidth
            />
            <Button type="submit" variant="outlined" startIcon={<SaveIcon />} sx={{ alignSelf: "flex-start" }}>
              Save Credentials
            </Button>
          </Stack>
        </Stack>
      </Paper>
    </Stack>
  );
}
