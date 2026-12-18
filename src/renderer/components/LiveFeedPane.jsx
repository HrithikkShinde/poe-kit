import React, { useEffect, useMemo, useState } from "react";
import {
  Avatar,
  Box,
  Button,
  Chip,
  IconButton,
  InputAdornment,
  Paper,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import HomeIcon from "@mui/icons-material/Home";
import SendIcon from "@mui/icons-material/Send";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteIcon from "@mui/icons-material/Delete";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweep";
import KeyboardIcon from "@mui/icons-material/Keyboard";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import PersonOffIcon from "@mui/icons-material/PersonOff";
import AutoGraphIcon from "@mui/icons-material/AutoGraph";
import { getRarityColor } from "../theme.js";
import PriceBadge from "./PriceBadge.jsx";

const formatAge = (createdAt, fallbackTimestamp, nowMs) => {
  if (!createdAt) return fallbackTimestamp || "";
  const diffSec = Math.max(0, Math.floor((nowMs - createdAt) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
};

export default function LiveFeedPane({
  activeGame,
  gameResults,
  currencyMap = {},
  selectedSearchName,
  onClearSearchFilter,
  setResults,
  onIgnoreSeller,
  onEstimateItem,
  onNotify,
}) {
  const [queryText, setQueryText] = useState("");
  const [asyncOnly, setAsyncOnly] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 3000);
    return () => clearInterval(timer);
  }, []);

  const filtered = useMemo(() => {
    const q = queryText.trim().toLowerCase();
    return gameResults.filter(r => {
      if (selectedSearchName && r.searchName !== selectedSearchName) return false;
      if (asyncOnly && !r.isAsyncTrade) return false;
      if (q) {
        const hay = [
          r.itemTitle,
          r.searchName,
          r.seller,
          r.price,
          ...(Array.isArray(r.mods) ? r.mods : []),
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [gameResults, selectedSearchName, asyncOnly, queryText]);

  const handleCopy = async text => {
    await window.poeApi.copyToClipboard(text);
    onNotify("Whisper copied to clipboard.", "success");
  };

  const handleDirectWhisper = async item => {
    try {
      await window.poeApi.sendDirectWhisper({
        game: item.game,
        token: item.whisperToken,
      });
      onNotify(`Direct whisper sent to ${item.seller || "seller"}.`, "success");
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  const handleTravelHideout = async item => {
    if (item.hideoutTokenExpiresAt && nowMs > item.hideoutTokenExpiresAt) {
      onNotify("Hideout token expired (>5 min old).", "warning");
      return;
    }
    try {
      await window.poeApi.travelToHideout({
        game: item.game,
        token: item.hideoutToken,
      });
      onNotify(`Traveling to ${item.seller || "seller"}'s hideout...`, "success");
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  return (
    <Box
      sx={{
        flexGrow: 1,
        minWidth: 0,
        display: "flex",
        flexDirection: "column",
        height: "100%",
      }}
    >
      {/* Feed Toolbar */}
      <Box
        sx={{
          px: 2,
          py: 1.25,
          borderBottom: "1px solid rgba(255, 255, 255, 0.06)",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 1,
        }}
      >
        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
          <Typography variant="subtitle2" sx={{ fontWeight: 700, mr: 0.5 }}>
            Live Feed ({filtered.length})
          </Typography>

          {selectedSearchName && (
            <Chip
              size="small"
              color="primary"
              label={`Search: ${selectedSearchName}`}
              onDelete={onClearSearchFilter}
              sx={{ height: 24 }}
            />
          )}

          <TextField
            size="small"
            placeholder="Filter items, mods, seller..."
            value={queryText}
            onChange={e => setQueryText(e.target.value)}
            sx={{ width: 220 }}
            slotProps={{
              input: {
                sx: { height: 32, fontSize: 13 },
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon sx={{ fontSize: 16 }} />
                  </InputAdornment>
                ),
              },
            }}
          />

          {activeGame === "poe2" && (
            <Chip
              size="small"
              label="Hideout / Async"
              color={asyncOnly ? "info" : "default"}
              variant={asyncOnly ? "filled" : "outlined"}
              onClick={() => setAsyncOnly(prev => !prev)}
              sx={{ height: 26, fontSize: 12 }}
            />
          )}
        </Stack>

        <Stack direction="row" spacing={1} alignItems="center">
          <Tooltip title="Press Ctrl+Shift+Space in-game to snipe the newest item immediately">
            <Chip
              size="small"
              icon={<KeyboardIcon sx={{ fontSize: 14 }} />}
              label="Ctrl+Shift+Space"
              variant="outlined"
              sx={{ height: 26, fontSize: 11, color: "text.secondary" }}
            />
          </Tooltip>
          <Button
            size="small"
            color="error"
            variant="outlined"
            startIcon={<DeleteSweepIcon fontSize="small" />}
            disabled={gameResults.length === 0}
            onClick={async () => setResults(await window.poeApi.clearResults())}
            sx={{ height: 28, fontSize: 12 }}
          >
            Clear
          </Button>
        </Stack>
      </Box>

      {/* Scrollable Rich Trade Cards */}
      <Box sx={{ flexGrow: 1, overflowY: "auto", p: 2 }}>
        {filtered.length === 0 ? (
          <Box
            sx={{
              height: "100%",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              color: "text.secondary",
              textAlign: "center",
              px: 3,
            }}
          >
            <Typography variant="subtitle1" sx={{ fontWeight: 600, mb: 0.5 }}>
              Waiting for {activeGame === "poe2" ? "Path of Exile 2" : "Path of Exile 1"} listings...
            </Typography>
            <Typography variant="body2" color="text.secondary" maxWidth={420}>
              New matches appear here in real time with item mods, gold fees, and 1-click Travel to Hideout or Direct Whisper.
            </Typography>
          </Box>
        ) : (
          <Stack spacing={1.25}>
            {filtered.map(item => {
              const isExpired = Boolean(
                item.hideoutTokenExpiresAt && nowMs > item.hideoutTokenExpiresAt
              );
              const rarityColor = getRarityColor(item.frameType);
              const enchantMods = Array.isArray(item.enchantMods) ? item.enchantMods : [];
              const implicitMods = Array.isArray(item.implicitMods) ? item.implicitMods : [];
              const runeMods = Array.isArray(item.runeMods) ? item.runeMods : [];
              const fracturedMods = Array.isArray(item.fracturedMods) ? item.fracturedMods : [];
              const desecratedMods = Array.isArray(item.desecratedMods) ? item.desecratedMods : [];
              const explicitMods = Array.isArray(item.explicitModsDetailed)
                ? item.explicitModsDetailed
                : Array.isArray(item.mods)
                  ? item.mods.map(t => ({ text: t, tier: null }))
                  : [];
              const craftedMods = Array.isArray(item.craftedMods) ? item.craftedMods : [];
              const combatStats = Array.isArray(item.combatStats) ? item.combatStats : [];
              const hasTopMods = enchantMods.length > 0 || implicitMods.length > 0 || runeMods.length > 0;
              const hasBottomMods =
                fracturedMods.length > 0 ||
                desecratedMods.length > 0 ||
                explicitMods.length > 0 ||
                craftedMods.length > 0;
              const hasAnyModBlock = hasTopMods || hasBottomMods;

              return (
                <Paper
                  key={item.id}
                  sx={{
                    p: 1.5,
                    borderLeft: `3px solid ${rarityColor}`,
                    opacity: isExpired ? 0.55 : 1,
                    transitionProperty: "background-color, border-color",
                    transitionDuration: "130ms",
                    "&:hover": {
                      bgcolor: "rgba(255, 255, 255, 0.03)",
                    },
                  }}
                >
                  <Stack
                    direction={{ xs: "column", sm: "row" }}
                    justifyContent="space-between"
                    alignItems={{ xs: "stretch", sm: "flex-start" }}
                    spacing={1.5}
                  >
                    {/* Left: Item Icon + Title + Full PoE Stat Breakdown */}
                    <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ minWidth: 0, flexGrow: 1 }}>
                      <Avatar
                        src={item.icon || undefined}
                        variant="rounded"
                        sx={{
                          width: 48,
                          height: 48,
                          bgcolor: "#090b10",
                          outline: "1px solid rgba(255, 255, 255, 0.1)",
                          outlineOffset: "-1px",
                          flexShrink: 0,
                          mt: 0.25,
                        }}
                      >
                        {(item.itemTitle || "?")[0]}
                      </Avatar>

                      <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                        <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Typography
                            variant="body1"
                            sx={{ fontWeight: 700, color: rarityColor, lineHeight: 1.25 }}
                          >
                            {item.itemTitle || item.searchName}
                          </Typography>
                          {item.ilvl && (
                            <Chip
                              size="small"
                              label={`iLvl ${item.ilvl}`}
                              variant="outlined"
                              sx={{ height: 18, fontSize: 10, fontVariantNumeric: "tabular-nums" }}
                            />
                          )}
                          {item.reqLevel && (
                            <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                              Req Lvl {item.reqLevel}
                            </Typography>
                          )}
                          {item.corrupted && (
                            <Chip
                              size="small"
                              label="Corrupted"
                              color="error"
                              variant="outlined"
                              sx={{ height: 18, fontSize: 10 }}
                            />
                          )}
                          {combatStats.map(st => (
                            <Chip
                              key={st.label}
                              size="small"
                              label={`${st.label} ${st.value}`}
                              variant="outlined"
                              sx={{ height: 18, fontSize: 10, color: "#cbd5e1", fontVariantNumeric: "tabular-nums" }}
                            />
                          ))}
                        </Stack>

                        <Stack direction="row" spacing={1} alignItems="center" sx={{ mt: 0.35, mb: hasAnyModBlock ? 0.75 : 0 }}>
                          <Typography variant="caption" color="text.secondary" sx={{ fontVariantNumeric: "tabular-nums" }}>
                            {formatAge(item.createdAt, item.timestamp, nowMs)}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">•</Typography>
                          <Typography variant="caption" color="primary.main" sx={{ fontWeight: 600 }}>
                            {item.searchName}
                          </Typography>
                          {item.seller && (
                            <>
                              <Typography variant="caption" color="text.secondary">•</Typography>
                              <Typography variant="caption" color="text.secondary" noWrap>
                                {item.seller}
                              </Typography>
                            </>
                          )}
                        </Stack>

                        {hasAnyModBlock && (
                          <Box
                            sx={{
                              p: 1,
                              borderRadius: 1.25,
                              bgcolor: "rgba(0, 0, 0, 0.28)",
                              border: "1px solid rgba(255, 255, 255, 0.06)",
                            }}
                          >
                            {enchantMods.map((m, idx) => (
                              <Typography key={`en-${idx}`} variant="caption" display="block" sx={{ color: "#b4b4ff", lineHeight: 1.45 }}>
                                {m}
                              </Typography>
                            ))}

                            {implicitMods.map((m, idx) => (
                              <Typography key={`im-${idx}`} variant="caption" display="block" sx={{ color: "#93c5fd", fontWeight: 600, lineHeight: 1.45 }}>
                                {m}
                              </Typography>
                            ))}

                            {runeMods.map((m, idx) => (
                              <Typography key={`rn-${idx}`} variant="caption" display="block" sx={{ color: "#67e8f9", fontWeight: 600, lineHeight: 1.45 }}>
                                {m} (rune)
                              </Typography>
                            ))}

                            {hasTopMods && hasBottomMods && (
                              <Box sx={{ my: 0.6, borderBottom: "1px solid rgba(255, 255, 255, 0.1)" }} />
                            )}

                            {fracturedMods.map((m, idx) => (
                              <Typography key={`fr-${idx}`} variant="caption" display="block" sx={{ color: "#d4b483", lineHeight: 1.45 }}>
                                {m}
                              </Typography>
                            ))}

                            {desecratedMods.map((m, idx) => (
                              <Typography key={`ds-${idx}`} variant="caption" display="block" sx={{ color: "#86efac", lineHeight: 1.45 }}>
                                {m}
                              </Typography>
                            ))}

                            {explicitMods.map((m, idx) => {
                              const isPrefix = String(m.tier || "").toUpperCase().startsWith("P");
                              const isSuffix = String(m.tier || "").toUpperCase().startsWith("S");
                              return (
                                <Stack key={`ex-${idx}`} direction="row" spacing={0.75} alignItems="center" sx={{ lineHeight: 1.45 }}>
                                  {m.tier && (
                                    <Box
                                      component="span"
                                      sx={{
                                        px: 0.55,
                                        py: 0.05,
                                        borderRadius: 0.75,
                                        fontSize: 10,
                                        fontWeight: 700,
                                        fontFamily: "Consolas, monospace",
                                        minWidth: 24,
                                        textAlign: "center",
                                        bgcolor: isPrefix
                                          ? "rgba(248, 113, 113, 0.18)"
                                          : isSuffix
                                            ? "rgba(96, 165, 250, 0.18)"
                                            : "rgba(255, 255, 255, 0.1)",
                                        color: isPrefix
                                          ? "#f87171"
                                          : isSuffix
                                            ? "#60a5fa"
                                            : "#cbd5e1",
                                      }}
                                    >
                                      {m.tier}
                                    </Box>
                                  )}
                                  <Typography variant="caption" sx={{ color: "#93c5fd", lineHeight: 1.45 }}>
                                    {m.text}
                                  </Typography>
                                </Stack>
                              );
                            })}

                            {craftedMods.map((m, idx) => (
                              <Typography key={`cr-${idx}`} variant="caption" display="block" sx={{ color: "#e2e8f0", lineHeight: 1.45 }}>
                                {m}
                              </Typography>
                            ))}

                            {(item.emptyPrefixes !== null ||
                              item.emptySuffixes !== null ||
                              item.totalEleRes) && (
                              <Stack
                                direction="row"
                                spacing={1.5}
                                flexWrap="wrap"
                                useFlexGap
                                sx={{
                                  mt: 0.75,
                                  pt: 0.6,
                                  borderTop: "1px solid rgba(255, 255, 255, 0.07)",
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {item.emptyPrefixes !== null && (
                                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                                    {item.emptyPrefixes} Empty Prefix
                                  </Typography>
                                )}
                                {item.emptySuffixes !== null && (
                                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                                    {item.emptySuffixes} Empty Suffix
                                  </Typography>
                                )}
                                {item.totalEleRes && (
                                  <Typography variant="caption" sx={{ color: "#4ade80", fontWeight: 600 }}>
                                    +{item.totalEleRes}% Total Ele Res
                                  </Typography>
                                )}
                              </Stack>
                            )}
                          </Box>
                        )}
                      </Box>
                    </Stack>

                    {/* Right: Price + Gold Fee + Big Primary Action */}
                    <Stack
                      direction={{ xs: "row", sm: "column" }}
                      alignItems={{ xs: "center", sm: "flex-end" }}
                      justifyContent="space-between"
                      spacing={0.75}
                      sx={{ flexShrink: 0, minWidth: 185 }}
                    >
                      <Stack alignItems={{ xs: "flex-start", sm: "flex-end" }} spacing={0.4}>
                        <PriceBadge item={item} currencyMap={currencyMap} />
                        {item.goldFee && (
                          <Typography
                            variant="caption"
                            sx={{
                              color: "#d4a853",
                              fontWeight: 600,
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            Fee: {item.goldFee.toLocaleString()} gold
                          </Typography>
                        )}
                      </Stack>

                      <Stack direction="row" spacing={0.5} alignItems="center">
                        {item.hideoutToken ? (
                          <Button
                            size="small"
                            variant="contained"
                            color="info"
                            disabled={isExpired}
                            startIcon={<HomeIcon fontSize="small" />}
                            onClick={() => handleTravelHideout(item)}
                            sx={{ height: 32, px: 1.5, fontSize: 12, whiteSpace: "nowrap" }}
                          >
                            {isExpired ? "Expired" : "Travel to Hideout"}
                          </Button>
                        ) : item.whisperToken ? (
                          <Button
                            size="small"
                            variant="contained"
                            color="primary"
                            startIcon={<SendIcon fontSize="small" />}
                            onClick={() => handleDirectWhisper(item)}
                            sx={{ height: 32, px: 1.5, fontSize: 12, whiteSpace: "nowrap" }}
                          >
                            Direct Whisper
                          </Button>
                        ) : item.whisperMessage ? (
                          <Button
                            size="small"
                            variant="outlined"
                            startIcon={<ContentCopyIcon fontSize="small" />}
                            onClick={() => handleCopy(item.whisperMessage)}
                            sx={{ height: 32, px: 1.5, fontSize: 12, whiteSpace: "nowrap" }}
                          >
                            Copy Whisper
                          </Button>
                        ) : null}

                        {item.whisperMessage && (item.hideoutToken || item.whisperToken) && (
                          <Tooltip title="Copy Whisper">
                            <IconButton size="small" onClick={() => handleCopy(item.whisperMessage)}>
                              <ContentCopyIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                        {onEstimateItem && (
                          <Tooltip title="Estimate Market Value & Compare">
                            <IconButton
                              size="small"
                              color="primary"
                              onClick={() => onEstimateItem(item)}
                            >
                              <AutoGraphIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                        {item.seller && onIgnoreSeller && (
                          <Tooltip title={`Ignore price-fixer "${item.seller}"`}>
                            <IconButton
                              size="small"
                              color="warning"
                              onClick={() => onIgnoreSeller(item.seller)}
                            >
                              <PersonOffIcon sx={{ fontSize: 16 }} />
                            </IconButton>
                          </Tooltip>
                        )}
                        <Tooltip title="Open Search on Trade Site">
                          <IconButton
                            size="small"
                            onClick={() => window.poeApi.openExternal(item.searchUrl)}
                          >
                            <OpenInNewIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                        <Tooltip title="Dismiss">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={async () =>
                              setResults(await window.poeApi.deleteResult(item.id))
                            }
                          >
                            <DeleteIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      </Stack>
                    </Stack>
                  </Stack>
                </Paper>
              );
            })}
          </Stack>
        )}
      </Box>
    </Box>
  );
}
