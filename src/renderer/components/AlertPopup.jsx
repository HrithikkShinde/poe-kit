import React, { useEffect, useState } from "react";
import {
  Box,
  CssBaseline,
  IconButton,
  Stack,
  ThemeProvider,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import HomeIcon from "@mui/icons-material/Home";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import { createGameTheme, getRarityColor } from "../theme.js";

export default function AlertPopup() {
  const [item, setItem] = useState(null);
  const game = item?.game === "poe1" ? "poe1" : "poe2";
  const theme = createGameTheme(game);

  useEffect(() => {
    const unsub = window.poeApi.onAlertPopupShow(nextItem => {
      if (nextItem) setItem(nextItem);
    });
    if (typeof window.poeApi.alertPopupReady === "function") {
      window.poeApi
        .alertPopupReady()
        .then(pending => {
          if (pending) setItem(pending);
        })
        .catch(() => {});
    }
    return unsub;
  }, []);

  const rarityColor = getRarityColor(item?.frameType ?? 2);
  const accent = game === "poe2" ? "#38bdf8" : "#d4a853";

  const handleOpenMain = () => {
    window.poeApi.showMainWindow();
    window.poeApi.hideAlertPopup();
  };

  const handleTravel = e => {
    e.stopPropagation();
    if (!item?.hideoutToken) return;
    window.poeApi
      .travelToHideout({ game, token: item.hideoutToken })
      .catch(() => {});
    window.poeApi.hideAlertPopup();
  };

  const handleCopy = e => {
    e.stopPropagation();
    if (!item?.whisperMessage) return;
    window.poeApi.copyToClipboard(item.whisperMessage);
    window.poeApi.hideAlertPopup();
  };

  const firstMod = Array.isArray(item?.mods) && item.mods.length > 0 ? item.mods[0] : "";

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        onClick={handleOpenMain}
        sx={{
          height: "100vh",
          p: 1.25,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          bgcolor: "#141318",
          borderLeft: `4px solid ${accent}`,
          borderTop: "1px solid rgba(255,255,255,0.08)",
          borderRight: "1px solid rgba(255,255,255,0.08)",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          cursor: "pointer",
          overflow: "hidden",
          userSelect: "none",
          "&:hover": { bgcolor: "#1a1820" },
        }}
      >
        {/* Top Row: Game badge + Search Name + Close */}
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
            <Typography
              sx={{
                fontSize: 10,
                fontWeight: 800,
                px: 0.6,
                py: 0.1,
                borderRadius: 0.5,
                bgcolor: game === "poe2" ? "rgba(56,189,248,0.18)" : "rgba(212,168,83,0.18)",
                color: accent,
                flexShrink: 0,
              }}
            >
              {game === "poe2" ? "PoE 2" : "PoE 1"}
            </Typography>
            <Typography sx={{ fontSize: 11, color: "#9b9488" }} noWrap>
              {item?.searchName || "Live Search Match"}
            </Typography>
          </Stack>
          <IconButton
            size="small"
            onClick={e => {
              e.stopPropagation();
              window.poeApi.hideAlertPopup();
            }}
            sx={{ p: 0.25, color: "#9b9488" }}
          >
            <CloseIcon sx={{ fontSize: 14 }} />
          </IconButton>
        </Stack>

        {/* Middle Row: Rarity Item Title + Price */}
        <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={1}>
          <Box sx={{ minWidth: 0, flexGrow: 1 }}>
            <Typography sx={{ fontSize: 13.5, fontWeight: 700, color: rarityColor }} noWrap>
              {item?.itemTitle || "New Listing Found"}
            </Typography>
            <Typography sx={{ fontSize: 10.5, color: "#93c5fd" }} noWrap>
              {firstMod || (item?.seller ? `Seller: ${item.seller}` : "Click to view in POE Kit")}
            </Typography>
          </Box>
          {item?.price && (
            <Typography
              sx={{
                fontSize: 13,
                fontWeight: 800,
                color: "#f2d28b",
                px: 0.85,
                py: 0.25,
                borderRadius: 0.75,
                bgcolor: "rgba(200,170,110,0.16)",
                border: "1px solid rgba(200,170,110,0.35)",
                flexShrink: 0,
              }}
            >
              {item.price}
            </Typography>
          )}
        </Stack>

        {/* Bottom Row: Seller / Gold fee + Quick Actions */}
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography sx={{ fontSize: 10, color: "#9b9488" }} noWrap>
            {[
              item?.seller || null,
              item?.goldFee ? `Fee: ${item.goldFee.toLocaleString()}g` : null,
            ]
              .filter(Boolean)
              .join(" • ") || "Click card to open POE Kit"}
          </Typography>
          <Stack direction="row" spacing={0.5}>
            {item?.hideoutToken && (
              <Box
                onClick={handleTravel}
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 0.35,
                  px: 0.75,
                  py: 0.2,
                  borderRadius: 0.6,
                  fontSize: 10.5,
                  fontWeight: 700,
                  bgcolor: accent,
                  color: "#0b0f17",
                  "&:hover": { opacity: 0.9 },
                }}
              >
                <HomeIcon sx={{ fontSize: 12 }} />
                <span>Hideout</span>
              </Box>
            )}
            {item?.whisperMessage && (
              <Box
                onClick={handleCopy}
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 0.3,
                  px: 0.65,
                  py: 0.2,
                  borderRadius: 0.6,
                  fontSize: 10.5,
                  bgcolor: "rgba(255,255,255,0.08)",
                  color: "#e5dfd3",
                }}
              >
                <ContentCopyIcon sx={{ fontSize: 11 }} />
                <span>Whisper</span>
              </Box>
            )}
          </Stack>
        </Stack>
      </Box>
    </ThemeProvider>
  );
}
