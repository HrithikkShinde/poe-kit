import { createTheme } from "@mui/material/styles";

export const RARITY_COLORS = {
  0: "#c8c8c8", // Normal
  1: "#8888ff", // Magic
  2: "#ffff77", // Rare
  3: "#e07a38", // Unique
  4: "#1ba29b", // Gem
  5: "#c9b38c", // Currency
  6: "#38bdf8", // Divination
  9: "#e0b354", // Foil/Relic
};

export const getRarityColor = frameType =>
  RARITY_COLORS[frameType] || "#f0f2f5";

export const createGameTheme = (activeGame = "poe2") => {
  const isPoe2 = activeGame === "poe2";

  return createTheme({
    palette: {
      mode: "dark",
      primary: { main: isPoe2 ? "#38bdf8" : "#d4a853" },
      secondary: { main: isPoe2 ? "#d4a853" : "#38bdf8" },
      background: {
        default: isPoe2 ? "#0a0e15" : "#0e0d12",
        paper: isPoe2 ? "#111722" : "#17151e",
      },
      divider: "rgba(255, 255, 255, 0.07)",
      success: { main: "#4ade80" },
      warning: { main: "#fbbf24" },
      error: { main: "#f87171" },
      info: { main: "#38bdf8" },
    },
    typography: {
      fontFamily: '"Segoe UI", "Inter", Roboto, Helvetica, Arial, sans-serif',
    },
    shape: {
      borderRadius: 10,
    },
    components: {
      MuiCssBaseline: {
        styleOverrides: {
          body: {
            overflow: "hidden",
            userSelect: "none",
          },
          "*::-webkit-scrollbar": {
            width: 6,
            height: 6,
          },
          "*::-webkit-scrollbar-track": {
            background: "transparent",
          },
          "*::-webkit-scrollbar-thumb": {
            background: "rgba(255, 255, 255, 0.14)",
            borderRadius: 6,
          },
          "*::-webkit-scrollbar-thumb:hover": {
            background: "rgba(255, 255, 255, 0.25)",
          },
        },
      },
      MuiPaper: {
        styleOverrides: {
          root: {
            backgroundImage: "none",
            border: "1px solid rgba(255, 255, 255, 0.07)",
          },
        },
      },
      MuiButton: {
        styleOverrides: {
          root: {
            textTransform: "none",
            fontWeight: 600,
            transitionProperty: "transform, background-color, border-color",
            transitionDuration: "130ms",
            "&:active": {
              transform: "scale(0.97)",
            },
          },
        },
      },
    },
  });
};
