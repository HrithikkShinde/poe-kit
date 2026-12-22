import React from "react";
import {
  Badge,
  Box,
  Button,
  Chip,
  IconButton,
  Stack,
  Tooltip,
  Typography,
} from "@mui/material";
import FiberManualRecordIcon from "@mui/icons-material/FiberManualRecord";
import VolumeUpIcon from "@mui/icons-material/VolumeUp";
import VolumeOffIcon from "@mui/icons-material/VolumeOff";
import PushPinIcon from "@mui/icons-material/PushPin";
import PushPinOutlinedIcon from "@mui/icons-material/PushPinOutlined";
import TerminalIcon from "@mui/icons-material/Terminal";
import AccountCircleIcon from "@mui/icons-material/AccountCircle";
import SettingsIcon from "@mui/icons-material/Settings";
import BoltIcon from "@mui/icons-material/Bolt";
import BookmarksIcon from "@mui/icons-material/Bookmarks";
import AutoGraphIcon from "@mui/icons-material/AutoGraph";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import SystemUpdateAltIcon from "@mui/icons-material/SystemUpdateAlt";

export default function TopBar({
  activeGame,
  onSelectGame,
  activeView,
  onSelectView,
  onOpenTradeInChrome,
  poe1LiveCount,
  poe2LiveCount,
  bookmarkCount,
  isRateLimited,
  alwaysOnTop,
  onTogglePin,
  soundEnabled,
  onToggleMute,
  hasErrors,
  auth,
  updateState,
  onDownloadUpdate,
  onInstallUpdate,
  onOpenDrawer,
}) {
  return (
    <Box
      component="header"
      sx={{
        height: 54,
        px: 2,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        borderBottom: "1px solid rgba(255, 255, 255, 0.08)",
        bgcolor: activeGame === "poe2" ? "#0d121c" : "#131119",
        flexShrink: 0,
      }}
    >
      {/* Left: Brand + Separate PoE 1 / PoE 2 Workspace Switcher */}
      <Stack direction="row" spacing={2} alignItems="center">
        <Typography
          variant="subtitle1"
          sx={{
            fontWeight: 800,
            letterSpacing: "0.02em",
            color: "primary.main",
            whiteSpace: "nowrap",
          }}
        >
          POE KIT
        </Typography>

        <Stack
          direction="row"
          spacing={0.5}
          sx={{
            p: 0.4,
            borderRadius: 2,
            bgcolor: "rgba(255, 255, 255, 0.04)",
            border: "1px solid rgba(255, 255, 255, 0.08)",
          }}
        >
          <Button
            size="small"
            onClick={() => onSelectGame("poe1")}
            sx={{
              px: 1.75,
              py: 0.45,
              borderRadius: 1.5,
              fontSize: 13,
              bgcolor:
                activeGame === "poe1" ? "rgba(212, 168, 83, 0.18)" : "transparent",
              color: activeGame === "poe1" ? "#e8c474" : "text.secondary",
              border:
                activeGame === "poe1"
                  ? "1px solid rgba(212, 168, 83, 0.45)"
                  : "1px solid transparent",
              "&:hover": {
                bgcolor:
                  activeGame === "poe1"
                    ? "rgba(212, 168, 83, 0.24)"
                    : "rgba(255, 255, 255, 0.05)",
              },
            }}
          >
            Path of Exile 1
            {poe1LiveCount > 0 && (
              <Box
                component="span"
                sx={{
                  ml: 1,
                  px: 0.7,
                  py: 0.1,
                  borderRadius: 1,
                  fontSize: 11,
                  fontVariantNumeric: "tabular-nums",
                  bgcolor: "rgba(74, 222, 128, 0.16)",
                  color: "#4ade80",
                }}
              >
                {poe1LiveCount}
              </Box>
            )}
          </Button>

          <Button
            size="small"
            onClick={() => onSelectGame("poe2")}
            sx={{
              px: 1.75,
              py: 0.45,
              borderRadius: 1.5,
              fontSize: 13,
              bgcolor:
                activeGame === "poe2" ? "rgba(56, 189, 248, 0.18)" : "transparent",
              color: activeGame === "poe2" ? "#7dd3fc" : "text.secondary",
              border:
                activeGame === "poe2"
                  ? "1px solid rgba(56, 189, 248, 0.45)"
                  : "1px solid transparent",
              "&:hover": {
                bgcolor:
                  activeGame === "poe2"
                    ? "rgba(56, 189, 248, 0.24)"
                    : "rgba(255, 255, 255, 0.05)",
              },
            }}
          >
            Path of Exile 2
            {poe2LiveCount > 0 && (
              <Box
                component="span"
                sx={{
                  ml: 1,
                  px: 0.7,
                  py: 0.1,
                  borderRadius: 1,
                  fontSize: 11,
                  fontVariantNumeric: "tabular-nums",
                  bgcolor: "rgba(74, 222, 128, 0.16)",
                  color: "#4ade80",
                }}
              >
                {poe2LiveCount}
              </Box>
            )}
          </Button>
        </Stack>
      </Stack>

      {/* Center: 3-Mode View Switcher */}
      <Stack
        direction="row"
        spacing={0.5}
        sx={{
          p: 0.35,
          borderRadius: 2,
          bgcolor: "rgba(255, 255, 255, 0.03)",
          border: "1px solid rgba(255, 255, 255, 0.07)",
        }}
      >
        <Button
          size="small"
          startIcon={<BoltIcon sx={{ fontSize: 16 }} />}
          onClick={() => onSelectView("live")}
          sx={{
            px: 1.4,
            py: 0.4,
            fontSize: 12.5,
            borderRadius: 1.5,
            bgcolor:
              activeView === "live" ? "rgba(255, 255, 255, 0.1)" : "transparent",
            color: activeView === "live" ? "text.primary" : "text.secondary",
          }}
        >
          Live Snipe
        </Button>
        <Button
          size="small"
          startIcon={<BookmarksIcon sx={{ fontSize: 15 }} />}
          onClick={() => onSelectView("bookmarks")}
          sx={{
            px: 1.4,
            py: 0.4,
            fontSize: 12.5,
            borderRadius: 1.5,
            bgcolor:
              activeView === "bookmarks"
                ? "rgba(255, 255, 255, 0.1)"
                : "transparent",
            color:
              activeView === "bookmarks" ? "text.primary" : "text.secondary",
          }}
        >
          Bookmarks{bookmarkCount > 0 ? ` (${bookmarkCount})` : ""}
        </Button>
        <Button
          size="small"
          startIcon={<AutoGraphIcon sx={{ fontSize: 15 }} />}
          onClick={() => onSelectView("pricecheck")}
          sx={{
            px: 1.4,
            py: 0.4,
            fontSize: 12.5,
            borderRadius: 1.5,
            bgcolor:
              activeView === "pricecheck"
                ? "rgba(255, 255, 255, 0.1)"
                : "transparent",
            color:
              activeView === "pricecheck" ? "text.primary" : "text.secondary",
          }}
        >
          Price Check
        </Button>
        <Button
          size="small"
          startIcon={<OpenInNewIcon sx={{ fontSize: 15 }} />}
          onClick={onOpenTradeInChrome}
          sx={{
            px: 1.4,
            py: 0.4,
            fontSize: 12.5,
            borderRadius: 1.5,
            color: "primary.main",
          }}
        >
          Open in Chrome
        </Button>
      </Stack>

      {/* Right: Status & Slide-over Controls */}
      <Stack direction="row" spacing={0.75} alignItems="center">
        {updateState?.status === "available" && (
          <Tooltip
            title={`POE Kit v${updateState.latestVersion} is available — click to download`}
          >
            <Button
              size="small"
              variant="contained"
              color="success"
              startIcon={<SystemUpdateAltIcon sx={{ fontSize: 15 }} />}
              onClick={onDownloadUpdate}
              sx={{
                height: 28,
                px: 1.4,
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 800,
                letterSpacing: "0.02em",
                textTransform: "none",
                color: "#052e16",
                bgcolor: "#4ade80",
                border: "1px solid #86efac",
                boxShadow: "0 0 0 0 rgba(74, 222, 128, 0.7)",
                "@keyframes pkUpdatePulse": {
                  "0%": { boxShadow: "0 0 0 0 rgba(74, 222, 128, 0.7)" },
                  "70%": { boxShadow: "0 0 0 8px rgba(74, 222, 128, 0)" },
                  "100%": { boxShadow: "0 0 0 0 rgba(74, 222, 128, 0)" },
                },
                animation: "pkUpdatePulse 1.8s infinite",
                "&:hover": {
                  bgcolor: "#86efac",
                },
              }}
            >
              Update v{updateState.latestVersion}
            </Button>
          </Tooltip>
        )}

        {updateState?.status === "downloading" && (
          <Chip
            size="small"
            icon={<SystemUpdateAltIcon sx={{ fontSize: 14 }} />}
            label={`Updating ${updateState.progress || 0}%`}
            color="info"
            sx={{ height: 26, fontSize: 11, fontWeight: 700 }}
          />
        )}

        {updateState?.status === "downloaded" && (
          <Tooltip
            title={`POE Kit v${updateState.latestVersion} downloaded — click to restart and install`}
          >
            <Button
              size="small"
              variant="contained"
              color="warning"
              startIcon={<SystemUpdateAltIcon sx={{ fontSize: 15 }} />}
              onClick={onInstallUpdate}
              sx={{
                height: 28,
                px: 1.4,
                borderRadius: 999,
                fontSize: 11.5,
                fontWeight: 800,
                letterSpacing: "0.02em",
                textTransform: "none",
                color: "#1c1917",
                bgcolor: "#fbbf24",
                border: "1px solid #fde68a",
                "@keyframes pkInstallPulse": {
                  "0%": { boxShadow: "0 0 0 0 rgba(251, 191, 36, 0.7)" },
                  "70%": { boxShadow: "0 0 0 8px rgba(251, 191, 36, 0)" },
                  "100%": { boxShadow: "0 0 0 0 rgba(251, 191, 36, 0)" },
                },
                animation: "pkInstallPulse 1.8s infinite",
                "&:hover": {
                  bgcolor: "#fde68a",
                },
              }}
            >
              Install v{updateState.latestVersion}
            </Button>
          </Tooltip>
        )}

        <Tooltip
          title={
            isRateLimited
              ? "GGG rate limit active — cooling down automatically"
              : "GGG API healthy"
          }
        >
          <Chip
            size="small"
            icon={<FiberManualRecordIcon sx={{ fontSize: 9 }} />}
            label={isRateLimited ? "Rate Limit" : "API OK"}
            color={isRateLimited ? "warning" : "success"}
            variant="outlined"
            sx={{ height: 26, fontSize: 11 }}
          />
        </Tooltip>

        <Tooltip
          title={
            alwaysOnTop
              ? "Pinned Always on Top (click to unpin)"
              : "Pin Window Always on Top"
          }
        >
          <IconButton
            size="small"
            color={alwaysOnTop ? "primary" : "default"}
            onClick={onTogglePin}
            sx={{ width: 34, height: 34 }}
          >
            {alwaysOnTop ? (
              <PushPinIcon fontSize="small" />
            ) : (
              <PushPinOutlinedIcon fontSize="small" />
            )}
          </IconButton>
        </Tooltip>

        <Tooltip
          title={
            soundEnabled ? "Sound ON (click to mute)" : "Sound MUTED (click to unmute)"
          }
        >
          <IconButton
            size="small"
            color={soundEnabled ? "primary" : "default"}
            onClick={onToggleMute}
            sx={{ width: 34, height: 34 }}
          >
            {soundEnabled ? (
              <VolumeUpIcon fontSize="small" />
            ) : (
              <VolumeOffIcon fontSize="small" />
            )}
          </IconButton>
        </Tooltip>

        <Tooltip title="Live Connection Logs">
          <IconButton
            size="small"
            onClick={() => onOpenDrawer("logs")}
            sx={{ width: 34, height: 34 }}
          >
            <Badge color="error" variant="dot" invisible={!hasErrors}>
              <TerminalIcon fontSize="small" />
            </Badge>
          </IconButton>
        </Tooltip>

        <Button
          size="small"
          variant={auth.hasSession ? "outlined" : "contained"}
          color={auth.hasSession ? "success" : "warning"}
          startIcon={<AccountCircleIcon fontSize="small" />}
          onClick={() => onOpenDrawer("account")}
          sx={{ height: 30, px: 1.4, fontSize: 12 }}
        >
          {auth.hasSession ? "Account" : "Sign In"}
        </Button>

        <Tooltip title="Settings & Sound">
          <IconButton
            size="small"
            onClick={() => onOpenDrawer("settings")}
            sx={{ width: 34, height: 34 }}
          >
            <SettingsIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Stack>
    </Box>
  );
}
