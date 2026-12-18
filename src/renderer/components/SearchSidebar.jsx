import React, { useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  Collapse,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import CloseIcon from "@mui/icons-material/Close";
import RefreshIcon from "@mui/icons-material/Refresh";
import DeleteIcon from "@mui/icons-material/Delete";
import PauseIcon from "@mui/icons-material/Pause";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import EditIcon from "@mui/icons-material/Edit";
import CheckIcon from "@mui/icons-material/Check";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import DownloadIcon from "@mui/icons-material/Download";
import MusicNoteIcon from "@mui/icons-material/MusicNote";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import { parseTradeUrl } from "../../shared/tradeUrl.js";
import { MAX_LIVE_SEARCHES } from "../../shared/constants.js";

const SOUND_CYCLE = ["default", "marimba", "drop", "bell", "silent"];
const SOUND_LABELS = {
  default: "Default sound",
  marimba: "Warm Marimba",
  drop: "Soft Raindrop",
  bell: "Deep Bell",
  silent: "Silent (muted)",
};

const getStatusMeta = s => {
  if (s.paused || s.status === "paused") {
    return { dot: "#64748b", label: "Paused", tooltip: "Paused — click Play to resume" };
  }
  if (s.isConnected || s.status === "live") {
    return { dot: "#4ade80", label: "Live", tooltip: "Connected & listening" };
  }
  if (s.status === "connecting") {
    return { dot: "#38bdf8", label: "Connecting", tooltip: "Resolving query / opening WebSocket..." };
  }
  if (s.status === "retrying") {
    const secs = Math.max(1, Math.round((s.nextRetryInMs || 0) / 1000));
    const detail = [
      s.lastCloseCode ? `Code ${s.lastCloseCode}` : null,
      s.lastCloseReason || null,
    ]
      .filter(Boolean)
      .join(" — ");
    return {
      dot: "#fbbf24",
      label: `Retry #${s.retryCount} (${secs}s)`,
      tooltip: detail ? `Disconnected (${detail}). Auto-retrying.` : "Auto-retrying with backoff.",
    };
  }
  if (s.lastError || s.status === "error") {
    return { dot: "#f87171", label: "Error", tooltip: s.lastError || "Connection error" };
  }
  return { dot: "#64748b", label: "Off", tooltip: "Disconnected" };
};

export default function SearchSidebar({
  activeGame,
  totalSocketCount,
  gameSockets,
  selectedSearchName,
  onSelectSearchName,
  setSockets,
  onSwitchGame,
  onOpenLogs,
  onNotify,
}) {
  const [addOpen, setAddOpen] = useState(false);
  const [name, setName] = useState("");
  const [searchUrl, setSearchUrl] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingName, setEditingName] = useState("");
  const [leagueDialogOpen, setLeagueDialogOpen] = useState(false);
  const [newLeague, setNewLeague] = useState("");
  const [availableLeagues, setAvailableLeagues] = useState([]);

  const urlPreview = useMemo(() => parseTradeUrl(searchUrl), [searchUrl]);
  const liveCount = gameSockets.filter(s => s.isConnected).length;
  const allPaused =
    gameSockets.length > 0 && gameSockets.every(s => s.paused);

  const globalHealthAlert = useMemo(() => {
    const active = gameSockets.filter(s => !s.paused);
    if (active.length === 0) return null;
    const live = active.filter(s => s.isConnected).length;
    const failing = active.filter(s => s.status === "error" || s.status === "retrying");
    if (live === 0 && failing.length === active.length) {
      const sample =
        failing[0]?.lastError ||
        [failing[0]?.lastCloseCode ? `WS ${failing[0].lastCloseCode}` : null, failing[0]?.lastCloseReason]
          .filter(Boolean)
          .join(" ") ||
        "GGG closed connections";
      return `All ${active.length} searches failing (${sample})`;
    }
    return null;
  }, [gameSockets]);

  const handleAdd = async e => {
    e.preventDefault();
    if (!urlPreview) {
      onNotify("Paste a valid PoE 1 or PoE 2 trade search URL.", "error");
      return;
    }
    try {
      const updated = await window.poeApi.addSearch({
        name: name.trim() || urlPreview.searchId.slice(0, 12),
        searchUrl: searchUrl.trim(),
      });
      setSockets(updated);
      setName("");
      setSearchUrl("");
      setAddOpen(false);
      if (urlPreview.game !== activeGame) {
        onSwitchGame(urlPreview.game);
        onNotify(`Added & switched to ${urlPreview.game === "poe2" ? "PoE 2" : "PoE 1"}.`, "success");
      } else {
        onNotify("Live search added.", "success");
      }
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  const commitRename = async id => {
    if (editingName.trim()) {
      const updated = await window.poeApi.renameSearch({
        id,
        name: editingName.trim(),
      });
      setSockets(updated);
    }
    setEditingId(null);
    setEditingName("");
  };

  const openLeagueDialog = async () => {
    setLeagueDialogOpen(true);
    setNewLeague("");
    try {
      const leagues = await window.poeApi.getLeagues(activeGame);
      setAvailableLeagues(leagues.map(l => l.id || l.text).filter(Boolean));
    } catch {
      setAvailableLeagues([]);
    }
  };

  const handleApplyLeague = async () => {
    if (!newLeague.trim()) return;
    const updated = await window.poeApi.updateLeague({
      game: activeGame,
      league: newLeague.trim(),
    });
    setSockets(updated);
    setLeagueDialogOpen(false);
    onNotify(`Switched ${activeGame.toUpperCase()} searches to "${newLeague.trim()}".`, "success");
  };

  const handleImport = async () => {
    try {
      const res = await window.poeApi.importYaml();
      setSockets(res.sockets);
      if (res.imported > 0 || res.skipped > 0) {
        onNotify(`Imported ${res.imported} searches (${res.skipped} skipped).`, "success");
      }
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  const handleExport = async () => {
    try {
      const res = await window.poeApi.exportYaml();
      if (res.exported) {
        onNotify(`Exported to ${res.path}`, "success");
      }
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  return (
    <Box
      sx={{
        width: 345,
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        borderRight: "1px solid rgba(255, 255, 255, 0.08)",
        bgcolor: "rgba(0, 0, 0, 0.18)",
        height: "100%",
      }}
    >
      {/* Sidebar Header */}
      <Box sx={{ p: 1.5, borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Stack direction="row" spacing={1} alignItems="center">
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              {activeGame === "poe2" ? "PoE 2 Searches" : "PoE 1 Searches"}
            </Typography>
            <Chip
              size="small"
              label={`${liveCount}/${gameSockets.length}`}
              color={liveCount > 0 ? "success" : "default"}
              variant="outlined"
              sx={{ height: 20, fontSize: 11, fontVariantNumeric: "tabular-nums" }}
            />
          </Stack>
          <Button
            size="small"
            variant={addOpen ? "outlined" : "contained"}
            startIcon={addOpen ? <CloseIcon fontSize="small" /> : <AddIcon fontSize="small" />}
            onClick={() => setAddOpen(prev => !prev)}
            disabled={!addOpen && totalSocketCount >= MAX_LIVE_SEARCHES}
            sx={{ height: 28, px: 1.25, fontSize: 12 }}
          >
            {addOpen ? "Cancel" : "Add"}
          </Button>
        </Stack>

        {/* Collapsible Quick-Add Form */}
        <Collapse in={addOpen}>
          <Stack component="form" spacing={1.25} onSubmit={handleAdd} sx={{ mt: 1.5 }}>
            <TextField
              size="small"
              label="Search Name"
              placeholder={activeGame === "poe2" ? "e.g. Breach Tablet" : "e.g. Mageblood"}
              value={name}
              onChange={e => setName(e.target.value)}
              fullWidth
            />
            <TextField
              size="small"
              label="Trade Search URL"
              placeholder={
                activeGame === "poe2"
                  ? "https://www.pathofexile.com/trade2/search/poe2/..."
                  : "https://www.pathofexile.com/trade/search/..."
              }
              value={searchUrl}
              onChange={e => setSearchUrl(e.target.value)}
              error={Boolean(searchUrl && !urlPreview)}
              helperText={
                searchUrl
                  ? urlPreview
                    ? `${urlPreview.game.toUpperCase()} • ${decodeURIComponent(urlPreview.league)}`
                    : "Invalid PoE 1 or PoE 2 trade URL"
                  : ""
              }
              fullWidth
            />
            <Button type="submit" variant="contained" size="small" disabled={!urlPreview}>
              {urlPreview && urlPreview.game !== activeGame
                ? `Add & Switch to ${urlPreview.game.toUpperCase()}`
                : `Start Live Search (${totalSocketCount}/${MAX_LIVE_SEARCHES})`}
            </Button>
          </Stack>
        </Collapse>
      </Box>

      {globalHealthAlert && (
        <Alert
          severity="error"
          sx={{ m: 1.25, mb: 0, py: 0.5, fontSize: 12 }}
          action={
            <Button size="small" color="inherit" onClick={onOpenLogs}>
              Log
            </Button>
          }
        >
          {globalHealthAlert}
        </Alert>
      )}

      {/* Scrollable Search Cards */}
      <Box sx={{ flexGrow: 1, overflowY: "auto", p: 1.25 }}>
        {gameSockets.length === 0 ? (
          <Box sx={{ textAlign: "center", py: 5, px: 2, color: "text.secondary" }}>
            <Typography variant="body2" sx={{ mb: 1 }}>
              No {activeGame === "poe2" ? "Path of Exile 2" : "Path of Exile 1"} searches yet.
            </Typography>
            <Button size="small" variant="outlined" startIcon={<AddIcon />} onClick={() => setAddOpen(true)}>
              Add First Search
            </Button>
          </Box>
        ) : (
          <Stack spacing={1}>
            {gameSockets.map(s => {
              const meta = getStatusMeta(s);
              const isSelected = selectedSearchName === s.name;
              const isEditing = editingId === s.id;

              return (
                <Paper
                  key={s.id}
                  onClick={() =>
                    !isEditing &&
                    onSelectSearchName(isSelected ? null : s.name)
                  }
                  sx={{
                    p: 1.25,
                    cursor: "pointer",
                    opacity: s.paused ? 0.6 : 1,
                    borderColor: isSelected
                      ? "primary.main"
                      : "rgba(255, 255, 255, 0.07)",
                    bgcolor: isSelected
                      ? "rgba(255, 255, 255, 0.05)"
                      : "background.paper",
                    transitionProperty: "border-color, background-color",
                    transitionDuration: "130ms",
                    "&:hover": {
                      borderColor: isSelected
                        ? "primary.main"
                        : "rgba(255, 255, 255, 0.18)",
                    },
                  }}
                >
                  <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
                    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 0 }}>
                      <Tooltip title={meta.tooltip}>
                        <Box
                          sx={{
                            width: 9,
                            height: 9,
                            borderRadius: "50%",
                            bgcolor: meta.dot,
                            flexShrink: 0,
                            boxShadow:
                              meta.label === "Live"
                                ? `0 0 8px ${meta.dot}`
                                : "none",
                          }}
                        />
                      </Tooltip>

                      {isEditing ? (
                        <Stack
                          direction="row"
                          spacing={0.5}
                          alignItems="center"
                          onClick={e => e.stopPropagation()}
                        >
                          <TextField
                            size="small"
                            variant="standard"
                            value={editingName}
                            autoFocus
                            onChange={e => setEditingName(e.target.value)}
                            onKeyDown={e => {
                              if (e.key === "Enter") commitRename(s.id);
                              if (e.key === "Escape") setEditingId(null);
                            }}
                          />
                          <IconButton size="small" color="success" onClick={() => commitRename(s.id)}>
                            <CheckIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Stack>
                      ) : (
                        <Typography variant="body2" sx={{ fontWeight: 700 }} noWrap>
                          {s.name}
                        </Typography>
                      )}
                    </Stack>

                    <Chip
                      size="small"
                      label={s.hitCount || 0}
                      color={s.hitCount > 0 ? "primary" : "default"}
                      variant={s.hitCount > 0 ? "filled" : "outlined"}
                      sx={{ height: 19, minWidth: 24, fontSize: 11, fontVariantNumeric: "tabular-nums" }}
                    />
                  </Stack>

                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    sx={{ mt: 0.75 }}
                  >
                    <Typography variant="caption" color="text.secondary" noWrap>
                      {s.league} • {meta.label}
                    </Typography>

                    <Stack
                      direction="row"
                      spacing={0.25}
                      onClick={e => e.stopPropagation()}
                    >
                      <Tooltip title={`Sound: ${SOUND_LABELS[s.soundStyle || "default"]} (click to cycle)`}>
                        <IconButton
                          size="small"
                          color={s.soundStyle === "silent" ? "warning" : s.soundStyle && s.soundStyle !== "default" ? "primary" : "default"}
                          sx={{ p: 0.4 }}
                          onClick={async () => {
                            const cur = s.soundStyle || "default";
                            const next = SOUND_CYCLE[(SOUND_CYCLE.indexOf(cur) + 1) % SOUND_CYCLE.length];
                            setSockets(await window.poeApi.setSearchSound({ id: s.id, soundStyle: next }));
                            onNotify(`"${s.name}" sound → ${SOUND_LABELS[next]}`, "info");
                          }}
                        >
                          {s.soundStyle === "silent" ? (
                            <VolumeOffIcon sx={{ fontSize: 14 }} />
                          ) : (
                            <MusicNoteIcon sx={{ fontSize: 14 }} />
                          )}
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Rename">
                        <IconButton
                          size="small"
                          sx={{ p: 0.4 }}
                          onClick={() => {
                            setEditingId(s.id);
                            setEditingName(s.name);
                          }}
                        >
                          <EditIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Open on Trade Site">
                        <IconButton
                          size="small"
                          sx={{ p: 0.4 }}
                          onClick={() => window.poeApi.openExternal(s.searchUrl)}
                        >
                          <OpenInNewIcon sx={{ fontSize: 14 }} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title={s.paused ? "Resume" : "Pause"}>
                        <IconButton
                          size="small"
                          sx={{ p: 0.4 }}
                          onClick={async () =>
                            setSockets(await window.poeApi.togglePauseSearch(s.id))
                          }
                        >
                          {s.paused ? (
                            <PlayArrowIcon sx={{ fontSize: 15 }} />
                          ) : (
                            <PauseIcon sx={{ fontSize: 15 }} />
                          )}
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Reconnect">
                        <IconButton
                          size="small"
                          sx={{ p: 0.4 }}
                          onClick={() => window.poeApi.reconnectSearch(s.id)}
                        >
                          <RefreshIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete">
                        <IconButton
                          size="small"
                          color="error"
                          sx={{ p: 0.4 }}
                          onClick={async () =>
                            setSockets(await window.poeApi.removeSearch(s.id))
                          }
                        >
                          <DeleteIcon sx={{ fontSize: 15 }} />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        )}
      </Box>

      {/* Sidebar Footer Quick Controls */}
      <Box
        sx={{
          p: 1.25,
          borderTop: "1px solid rgba(255, 255, 255, 0.06)",
          bgcolor: "rgba(0, 0, 0, 0.2)",
        }}
      >
        <Stack direction="row" spacing={0.75} flexWrap="wrap" useFlexGap justifyContent="space-between">
          <Tooltip title={allPaused ? "Resume all searches for this game" : "Pause all searches for this game (frees socket cap)"}>
            <span>
              <Button
                size="small"
                variant="outlined"
                startIcon={allPaused ? <PlayArrowIcon /> : <PauseIcon />}
                disabled={gameSockets.length === 0}
                onClick={async () =>
                  setSockets(
                    await window.poeApi.setGamePaused({
                      game: activeGame,
                      paused: !allPaused,
                    })
                  )
                }
                sx={{ fontSize: 11, px: 1 }}
              >
                {allPaused ? "Resume All" : "Pause All"}
              </Button>
            </span>
          </Tooltip>

          <Tooltip title="Switch league for all searches in this game">
            <span>
              <Button
                size="small"
                variant="outlined"
                startIcon={<SwapHorizIcon />}
                disabled={gameSockets.length === 0}
                onClick={openLeagueDialog}
                sx={{ fontSize: 11, px: 1 }}
              >
                League
              </Button>
            </span>
          </Tooltip>

          <Stack direction="row" spacing={0.25}>
            <Tooltip title="Reconnect All">
              <span>
                <IconButton
                  size="small"
                  disabled={gameSockets.length === 0}
                  onClick={() => window.poeApi.reconnectAllSearches()}
                >
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
            <Tooltip title="Import YAML">
              <IconButton size="small" onClick={handleImport}>
                <UploadFileIcon fontSize="small" />
              </IconButton>
            </Tooltip>
            <Tooltip title="Export YAML">
              <span>
                <IconButton
                  size="small"
                  disabled={totalSocketCount === 0}
                  onClick={handleExport}
                >
                  <DownloadIcon fontSize="small" />
                </IconButton>
              </span>
            </Tooltip>
          </Stack>
        </Stack>
      </Box>

      {/* League Switcher Dialog */}
      <Dialog open={leagueDialogOpen} onClose={() => setLeagueDialogOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>
          Switch {activeGame === "poe2" ? "PoE 2" : "PoE 1"} League
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Updates all saved {activeGame === "poe2" ? "Path of Exile 2" : "Path of Exile 1"} searches to the new league and reconnects.
            </Typography>
            {availableLeagues.length > 0 ? (
              <TextField
                select
                size="small"
                label="Target League"
                value={newLeague}
                onChange={e => setNewLeague(e.target.value)}
              >
                {availableLeagues.map(l => (
                  <MenuItem key={l} value={l}>
                    {l}
                  </MenuItem>
                ))}
              </TextField>
            ) : (
              <TextField
                size="small"
                label="Target League Name"
                placeholder="e.g. Conquerors of Wraeclast"
                value={newLeague}
                onChange={e => setNewLeague(e.target.value)}
              />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setLeagueDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleApplyLeague} disabled={!newLeague.trim()}>
            Update &amp; Reconnect
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
