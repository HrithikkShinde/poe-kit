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
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import CreateNewFolderIcon from "@mui/icons-material/CreateNewFolder";
import FolderIcon from "@mui/icons-material/Folder";
import FolderOpenIcon from "@mui/icons-material/FolderOpen";
import PlayArrowIcon from "@mui/icons-material/PlayArrow";
import PlaylistPlayIcon from "@mui/icons-material/PlaylistPlay";
import DeleteIcon from "@mui/icons-material/Delete";
import AddIcon from "@mui/icons-material/Add";
import UploadFileIcon from "@mui/icons-material/UploadFile";
import ShareIcon from "@mui/icons-material/Share";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import BackupIcon from "@mui/icons-material/Backup";
import RestoreIcon from "@mui/icons-material/Restore";
import {
  exportFolderToBetterTradingString,
  parseBetterTradingImport,
} from "../../shared/betterTrading.js";
import { parseTradeUrl } from "../../shared/tradeUrl.js";

const uid = () =>
  typeof crypto !== "undefined" && crypto.randomUUID
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export default function BookmarksView({
  activeGame,
  currentLeague,
  bookmarkFolders,
  setBookmarkFolders,
  sockets,
  setSockets,
  onBackupRestored,
  onNotify,
}) {
  const [expanded, setExpanded] = useState({});
  const [newFolderName, setNewFolderName] = useState("");
  const [addingToFolderId, setAddingToFolderId] = useState(null);
  const [newBmTitle, setNewBmTitle] = useState("");
  const [newBmUrl, setNewBmUrl] = useState("");
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");

  const gameFolders = useMemo(
    () => bookmarkFolders.filter(f => f.game === activeGame),
    [bookmarkFolders, activeGame]
  );

  const activeUrls = useMemo(
    () => new Set(sockets.map(s => s.searchUrl)),
    [sockets]
  );

  const persistFolders = async nextAll => {
    const saved = await window.poeApi.saveBookmarks(nextAll);
    setBookmarkFolders(saved);
  };

  const handleCreateFolder = async e => {
    e.preventDefault();
    const title = newFolderName.trim();
    if (!title) return;
    const folder = {
      id: uid(),
      title,
      game: activeGame,
      bookmarks: [],
    };
    await persistFolders([folder, ...bookmarkFolders]);
    setExpanded(prev => ({ ...prev, [folder.id]: true }));
    setNewFolderName("");
    onNotify(`Created folder "${title}".`, "success");
  };

  const handleDeleteFolder = async folderId => {
    const next = bookmarkFolders.filter(f => f.id !== folderId);
    await persistFolders(next);
    onNotify("Folder deleted.", "info");
  };

  const handleAddBookmark = async folderId => {
    const parsed = parseTradeUrl(newBmUrl);
    if (!parsed) {
      onNotify("Paste a valid PoE 1 or PoE 2 trade URL.", "error");
      return;
    }
    const next = bookmarkFolders.map(f => {
      if (f.id !== folderId) return f;
      return {
        ...f,
        bookmarks: [
          ...f.bookmarks,
          {
            id: uid(),
            title: newBmTitle.trim() || parsed.searchId.slice(0, 12),
            searchUrl: newBmUrl.trim(),
            game: parsed.game,
          },
        ],
      };
    });
    await persistFolders(next);
    setAddingToFolderId(null);
    setNewBmTitle("");
    setNewBmUrl("");
    onNotify("Bookmark saved.", "success");
  };

  const handleDeleteBookmark = async (folderId, bookmarkId) => {
    const next = bookmarkFolders.map(f =>
      f.id === folderId
        ? { ...f, bookmarks: f.bookmarks.filter(b => b.id !== bookmarkId) }
        : f
    );
    await persistFolders(next);
  };

  const handleGoLiveOne = async bm => {
    if (activeUrls.has(bm.searchUrl)) {
      onNotify(`"${bm.title}" is already in Live Searches.`, "info");
      return;
    }
    try {
      const updated = await window.poeApi.addSearch({
        name: bm.title,
        searchUrl: bm.searchUrl,
      });
      setSockets(updated);
      onNotify(`Started live search: ${bm.title}`, "success");
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  const handleGoLiveFolder = async folder => {
    let added = 0;
    let updatedSockets = sockets;
    for (const bm of folder.bookmarks) {
      if (activeUrls.has(bm.searchUrl)) continue;
      try {
        updatedSockets = await window.poeApi.addSearch({
          name: bm.title,
          searchUrl: bm.searchUrl,
        });
        added += 1;
      } catch (err) {
        onNotify(err.message || String(err), "warning");
        break;
      }
    }
    setSockets(updatedSockets);
    onNotify(
      added > 0
        ? `Started ${added} live search(es) from "${folder.title}".`
        : "All searches in this folder are already active.",
      added > 0 ? "success" : "info"
    );
  };

  const runBetterTradingImport = async rawText => {
    try {
      const importedFolders = parseBetterTradingImport(rawText, {
        defaultGame: activeGame,
        defaultLeague: currentLeague || "Standard",
      });
      const stamped = importedFolders.map(f => ({
        id: uid(),
        title: f.title,
        game: f.game,
        bookmarks: f.bookmarks.map(b => ({ ...b, id: uid() })),
      }));
      await persistFolders([...stamped, ...bookmarkFolders]);
      const nextExp = { ...expanded };
      for (const f of stamped) nextExp[f.id] = true;
      setExpanded(nextExp);
      setImportOpen(false);
      setImportText("");
      const totalBm = stamped.reduce((acc, f) => acc + f.bookmarks.length, 0);
      onNotify(
        `Imported ${stamped.length} folder(s) with ${totalBm} bookmark(s) from Better Trading!`,
        "success"
      );
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  const handleImportFile = async () => {
    const content = await window.poeApi.importBetterTradingFile();
    if (content) {
      await runBetterTradingImport(content);
    }
  };

  const handleShareFolder = folder => {
    const str = exportFolderToBetterTradingString(folder);
    window.poeApi.copyToClipboard(str);
    onNotify(`Copied Better Trading share string for "${folder.title}".`, "success");
  };

  const handleExportBackup = async () => {
    const res = await window.poeApi.exportFullBackup();
    if (res?.exported) {
      onNotify(`Saved full backup to ${res.path}`, "success");
    }
  };

  const handleImportBackup = async () => {
    try {
      const res = await window.poeApi.importFullBackup();
      if (res?.imported) {
        onBackupRestored(res);
        onNotify("Restored full backup (folders, searches & ignore list).", "success");
      }
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  return (
    <Box sx={{ flexGrow: 1, overflowY: "auto", p: 2.5 }}>
      <Stack spacing={2.5} maxWidth={1080} sx={{ mx: "auto" }}>
        {/* Header Bar */}
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5}>
          <Box>
            <Typography variant="h6" sx={{ fontWeight: 700 }}>
              {activeGame === "poe2" ? "Path of Exile 2" : "Path of Exile 1"} Bookmarks &amp; Folders
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Organize league-proof searches, import your Better Path of Exile Trading folders, and launch live searches in 1 click.
            </Typography>
          </Box>

          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button
              size="small"
              variant="contained"
              startIcon={<UploadFileIcon />}
              onClick={() => setImportOpen(true)}
            >
              Import Better Trading
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<BackupIcon />}
              onClick={handleExportBackup}
            >
              Backup All
            </Button>
            <Button
              size="small"
              variant="outlined"
              startIcon={<RestoreIcon />}
              onClick={handleImportBackup}
            >
              Restore
            </Button>
          </Stack>
        </Stack>

        {/* Quick Create Folder Bar */}
        <Paper sx={{ p: 1.5 }}>
          <Stack component="form" direction="row" spacing={1.25} onSubmit={handleCreateFolder}>
            <TextField
              size="small"
              fullWidth
              placeholder="New folder name (e.g. League Start, Crafting Bases, Ring Flips)..."
              value={newFolderName}
              onChange={e => setNewFolderName(e.target.value)}
            />
            <Button
              type="submit"
              variant="outlined"
              startIcon={<CreateNewFolderIcon />}
              disabled={!newFolderName.trim()}
              sx={{ whiteSpace: "nowrap" }}
            >
              New Folder
            </Button>
          </Stack>
        </Paper>

        {/* Folders List */}
        {gameFolders.length === 0 ? (
          <Paper sx={{ p: 5, textAlign: "center", color: "text.secondary" }}>
            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.75 }}>
              No {activeGame === "poe2" ? "PoE 2" : "PoE 1"} bookmark folders yet
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              Click <b>Import Better Trading</b> to paste a folder share string (<code>3:eyJ...</code>) or import a Better Trading JSON backup, or create a new folder above.
            </Typography>
            <Button variant="contained" startIcon={<UploadFileIcon />} onClick={() => setImportOpen(true)}>
              Import from Better Trading
            </Button>
          </Paper>
        ) : (
          <Stack spacing={1.5}>
            {gameFolders.map(folder => {
              const isOpen = expanded[folder.id] ?? true;
              return (
                <Paper key={folder.id} sx={{ overflow: "hidden" }}>
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    alignItems="center"
                    onClick={() =>
                      setExpanded(prev => ({ ...prev, [folder.id]: !isOpen }))
                    }
                    sx={{
                      px: 2,
                      py: 1.25,
                      cursor: "pointer",
                      bgcolor: "rgba(255, 255, 255, 0.025)",
                      "&:hover": { bgcolor: "rgba(255, 255, 255, 0.045)" },
                    }}
                  >
                    <Stack direction="row" spacing={1.25} alignItems="center">
                      {isOpen ? (
                        <FolderOpenIcon color="primary" fontSize="small" />
                      ) : (
                        <FolderIcon color="primary" fontSize="small" />
                      )}
                      <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                        {folder.title}
                      </Typography>
                      <Chip
                        size="small"
                        label={`${folder.bookmarks.length} search(es)`}
                        variant="outlined"
                        sx={{ height: 20, fontSize: 11, fontVariantNumeric: "tabular-nums" }}
                      />
                    </Stack>

                    <Stack direction="row" spacing={0.5} onClick={e => e.stopPropagation()}>
                      <Tooltip title="Launch entire folder into Live Search">
                        <span>
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<PlaylistPlayIcon />}
                            disabled={folder.bookmarks.length === 0}
                            onClick={() => handleGoLiveFolder(folder)}
                            sx={{ height: 28, fontSize: 12 }}
                          >
                            Go Live All
                          </Button>
                        </span>
                      </Tooltip>
                      <Tooltip title="Add search to folder">
                        <IconButton
                          size="small"
                          onClick={() => {
                            setExpanded(prev => ({ ...prev, [folder.id]: true }));
                            setAddingToFolderId(
                              addingToFolderId === folder.id ? null : folder.id
                            );
                          }}
                        >
                          <AddIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Copy Better Trading share string">
                        <IconButton size="small" onClick={() => handleShareFolder(folder)}>
                          <ShareIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                      <Tooltip title="Delete folder">
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => handleDeleteFolder(folder.id)}
                        >
                          <DeleteIcon fontSize="small" />
                        </IconButton>
                      </Tooltip>
                    </Stack>
                  </Stack>

                  <Collapse in={isOpen}>
                    <Box sx={{ p: 1.5, borderTop: "1px solid rgba(255, 255, 255, 0.06)" }}>
                      {addingToFolderId === folder.id && (
                        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mb: 1.5 }}>
                          <TextField
                            size="small"
                            label="Name"
                            value={newBmTitle}
                            onChange={e => setNewBmTitle(e.target.value)}
                            sx={{ width: { xs: "100%", sm: 200 } }}
                          />
                          <TextField
                            size="small"
                            fullWidth
                            label="Trade Search URL"
                            value={newBmUrl}
                            onChange={e => setNewBmUrl(e.target.value)}
                          />
                          <Button
                            variant="contained"
                            size="small"
                            onClick={() => handleAddBookmark(folder.id)}
                          >
                            Save
                          </Button>
                        </Stack>
                      )}

                      {folder.bookmarks.length === 0 ? (
                        <Typography variant="caption" color="text.secondary">
                          Empty folder — click + to add a bookmark or capture one from the Trade Browser tab.
                        </Typography>
                      ) : (
                        <Stack spacing={0.75}>
                          {folder.bookmarks.map(bm => {
                            const isLive = activeUrls.has(bm.searchUrl);
                            return (
                              <Stack
                                key={bm.id}
                                direction="row"
                                justifyContent="space-between"
                                alignItems="center"
                                sx={{
                                  px: 1.25,
                                  py: 0.75,
                                  borderRadius: 1,
                                  bgcolor: "rgba(0, 0, 0, 0.22)",
                                }}
                              >
                                <Box sx={{ minWidth: 0 }}>
                                  <Stack direction="row" spacing={1} alignItems="center">
                                    <Typography variant="body2" sx={{ fontWeight: 600 }} noWrap>
                                      {bm.title}
                                    </Typography>
                                    {isLive && (
                                      <Chip size="small" label="Active" color="success" variant="outlined" sx={{ height: 18, fontSize: 10 }} />
                                    )}
                                  </Stack>
                                  <Typography variant="caption" color="text.secondary" noWrap display="block" sx={{ maxWidth: 560 }}>
                                    {bm.searchUrl}
                                  </Typography>
                                </Box>

                                <Stack direction="row" spacing={0.5}>
                                  <Button
                                    size="small"
                                    variant={isLive ? "outlined" : "contained"}
                                    startIcon={<PlayArrowIcon fontSize="small" />}
                                    disabled={isLive}
                                    onClick={() => handleGoLiveOne(bm)}
                                    sx={{ height: 28, fontSize: 12 }}
                                  >
                                    {isLive ? "Live" : "Go Live"}
                                  </Button>
                                  <Tooltip title="Open in browser">
                                    <IconButton
                                      size="small"
                                      onClick={() => window.poeApi.openExternal(bm.searchUrl)}
                                    >
                                      <OpenInNewIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                  </Tooltip>
                                  <Tooltip title="Delete bookmark">
                                    <IconButton
                                      size="small"
                                      color="error"
                                      onClick={() => handleDeleteBookmark(folder.id, bm.id)}
                                    >
                                      <DeleteIcon sx={{ fontSize: 16 }} />
                                    </IconButton>
                                  </Tooltip>
                                </Stack>
                              </Stack>
                            );
                          })}
                        </Stack>
                      )}
                    </Box>
                  </Collapse>
                </Paper>
              );
            })}
          </Stack>
        )}
      </Stack>

      {/* Better Trading Importer Dialog */}
      <Dialog open={importOpen} onClose={() => setImportOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Import from Better Path of Exile Trading</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Alert severity="info">
              In Chrome&apos;s <b>Better Path of Exile Trading</b> extension, click <b>Share / Export Folder</b> (copies a string like <code>3:eyJ...</code>) and paste it below — or import a full Better Trading <code>.json</code> backup file.
            </Alert>
            <TextField
              multiline
              minRows={4}
              maxRows={8}
              label="Paste Better Trading export string (3:..., 4:..., or JSON)"
              placeholder="3:eyJpY24iOiJyaW5nIiwidGl0IjoiUmluZ3MiLCJ0cnMiOltdfQ=="
              value={importText}
              onChange={e => setImportText(e.target.value)}
              fullWidth
            />
            <Button variant="outlined" startIcon={<UploadFileIcon />} onClick={handleImportFile}>
              Or Choose Better Trading .json File
            </Button>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImportOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            disabled={!importText.trim()}
            onClick={() => runBetterTradingImport(importText)}
          >
            Import Folders
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
