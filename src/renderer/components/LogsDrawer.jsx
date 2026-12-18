import React from "react";
import { Box, Button, Stack, Typography } from "@mui/material";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DeleteSweepIcon from "@mui/icons-material/DeleteSweep";

export default function LogsDrawer({
  diagnosticLogs,
  setDiagnosticLogs,
  onNotify,
}) {
  const handleCopy = () => {
    const text = diagnosticLogs
      .map(l => `[${l.timestamp}] [${l.searchName}] ${l.message}`)
      .join("\n");
    window.poeApi.copyToClipboard(text);
    onNotify("Copied connection log to clipboard.", "success");
  };

  return (
    <Stack spacing={1.5} sx={{ height: "100%" }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="body2" color="text.secondary">
          {diagnosticLogs.length} recent connection event(s)
        </Typography>
        <Stack direction="row" spacing={1}>
          <Button
            size="small"
            variant="outlined"
            startIcon={<ContentCopyIcon fontSize="small" />}
            disabled={diagnosticLogs.length === 0}
            onClick={handleCopy}
          >
            Copy
          </Button>
          <Button
            size="small"
            variant="outlined"
            color="error"
            startIcon={<DeleteSweepIcon fontSize="small" />}
            disabled={diagnosticLogs.length === 0}
            onClick={async () =>
              setDiagnosticLogs(await window.poeApi.clearDiagnosticLogs())
            }
          >
            Clear
          </Button>
        </Stack>
      </Stack>

      <Box
        sx={{
          flexGrow: 1,
          overflowY: "auto",
          bgcolor: "#080a0f",
          border: "1px solid rgba(255, 255, 255, 0.08)",
          borderRadius: 1.5,
          p: 1.5,
          fontFamily: "Consolas, monospace",
          fontSize: 12,
          userSelect: "text",
        }}
      >
        {diagnosticLogs.length === 0 ? (
          <Typography variant="caption" color="text.secondary">
            No connection events recorded yet.
          </Typography>
        ) : (
          diagnosticLogs.map(log => (
            <Box
              key={log.id}
              sx={{
                mb: 0.6,
                lineHeight: 1.45,
                color:
                  log.level === "error"
                    ? "error.light"
                    : log.level === "warn"
                      ? "warning.light"
                      : log.level === "success"
                        ? "success.light"
                        : "text.secondary",
              }}
            >
              [{log.timestamp}] [{log.searchName}] {log.message}
            </Box>
          ))
        )}
      </Box>
    </Stack>
  );
}
