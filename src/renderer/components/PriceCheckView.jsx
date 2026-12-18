import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Collapse,
  IconButton,
  MenuItem,
  Paper,
  Select,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from "@mui/material";
import ContentPasteIcon from "@mui/icons-material/ContentPaste";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import SearchIcon from "@mui/icons-material/Search";
import RefreshIcon from "@mui/icons-material/Refresh";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import AutoGraphIcon from "@mui/icons-material/AutoGraph";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import VisibilityIcon from "@mui/icons-material/Visibility";
import HomeIcon from "@mui/icons-material/Home";
import BoltIcon from "@mui/icons-material/Bolt";
import PriceBadge from "./PriceBadge.jsx";
import { getRarityColor } from "../theme.js";

const RARITY_TO_FRAME = {
  Normal: 0,
  Magic: 1,
  Rare: 2,
  Unique: 3,
  Gem: 4,
  Currency: 5,
};

const formatAge = iso => {
  if (!iso) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
};

const getTierBadgeStyle = tier => {
  if (!tier) return null;
  const t = String(tier).toUpperCase();
  if (t.startsWith("P")) return { color: "#fca5a5", bg: "rgba(239, 68, 68, 0.18)", border: "rgba(239, 68, 68, 0.4)" };
  if (t.startsWith("S")) return { color: "#7dd3fc", bg: "rgba(56, 189, 248, 0.18)", border: "rgba(56, 189, 248, 0.4)" };
  if (t === "IMP") return { color: "#fcd34d", bg: "rgba(245, 158, 11, 0.18)", border: "rgba(245, 158, 11, 0.4)" };
  if (t === "ENC") return { color: "#d8b4fe", bg: "rgba(168, 85, 247, 0.18)", border: "rgba(168, 85, 247, 0.4)" };
  return { color: "#cbd5e1", bg: "rgba(148, 163, 184, 0.18)", border: "rgba(148, 163, 184, 0.4)" };
};

const buildDefaultSearchOptions = (item, targetGame) => ({
  status: targetGame === "poe2" ? "securable" : "online",
  currency: "any",
  indexed: "any",
  rarity:
    item?.rarity && ["Unique", "Rare", "Magic", "Normal"].includes(item.rarity)
      ? item.rarity.toLowerCase()
      : "any",
  corrupted: item?.corrupted ? "true" : "any",
  ilvl: { enabled: false, min: item?.ilvl ?? "", max: "" },
  reqLevel: { enabled: false, min: "", max: item?.reqLevel ?? "" },
  equipment: {
    armour: { enabled: false, min: item?.armour ?? "", max: "" },
    evasion: { enabled: false, min: item?.evasion ?? "", max: "" },
    energyShield: { enabled: false, min: item?.energyShield ?? "", max: "" },
    spirit: { enabled: false, min: item?.spiritBase ?? "", max: "" },
    dps: {
      enabled: false,
      min: item?.weaponDps?.totalDps ? Math.floor(item.weaponDps.totalDps * 0.9) : "",
      max: "",
    },
  },
  manualSearch: false,
});

const compactInputSx = {
  width: 58,
  "& .MuiInputBase-root": {
    height: 24,
    fontSize: 11,
    bgcolor: "rgba(255,255,255,0.04)",
  },
  "& input": {
    px: 0.6,
    py: 0,
    textAlign: "center",
  },
};

export default function PriceCheckView({
  activeGame,
  currentLeague,
  currencyMap = {},
  incomingCheck,
  onClearIncoming,
  onSwitchGame,
  onNotify,
}) {
  const [rawInput, setRawInput] = useState("");
  const [parsedItem, setParsedItem] = useState(null);
  const [filters, setFilters] = useState([]);
  const [searchOptions, setSearchOptions] = useState(() =>
    buildDefaultSearchOptions(null, activeGame)
  );
  const [presetMode, setPresetMode] = useState("quick");
  const [showHiddenMods, setShowHiddenMods] = useState(false);
  const [expandedRow, setExpandedRow] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [checkGame, setCheckGame] = useState(activeGame);

  const runLivePrediction = async (itemObj, filterList, optsObj, targetGame) => {
    if (!itemObj) return;
    setLoading(true);
    setExpandedRow(null);
    try {
      const res = await window.poeApi.runPriceCheck({
        game: targetGame,
        league: currentLeague || "Standard",
        parsedItem: itemObj,
        customFilters: filterList,
        searchOptions: optsObj,
      });
      setResult(res);
    } catch (err) {
      onNotify(err.message || String(err), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleAnalyzeItem = async ({ rawText = "", liveListing = null, preferredGame = null }) => {
    setLoading(true);
    setResult(null);
    setShowHiddenMods(false);
    setExpandedRow(null);
    setPresetMode("quick");
    try {
      const prep = await window.poeApi.parsePriceCheck({
        rawText,
        liveListing,
        fallbackGame: preferredGame || activeGame,
      });
      if (!prep?.parsedItem) {
        onNotify(
          "Clipboard does not contain a Path of Exile item. Hover an item in-game and press Ctrl+C first.",
          "warning"
        );
        setLoading(false);
        return;
      }

      const resolvedGame = prep.game || activeGame;
      setCheckGame(resolvedGame);
      if (resolvedGame !== activeGame) {
        onSwitchGame(resolvedGame);
      }

      const initialOpts = buildDefaultSearchOptions(prep.parsedItem, resolvedGame);
      const initialFilters = (prep.matchedStats || []).map(m => ({
        ...m,
        min:
          Number.isFinite(m.value) && m.value > 0
            ? Math.max(1, Math.floor(m.value * 0.9))
            : "",
        max: "",
      }));

      setParsedItem(prep.parsedItem);
      setSearchOptions(initialOpts);
      setFilters(initialFilters);

      await runLivePrediction(prep.parsedItem, initialFilters, initialOpts, resolvedGame);
    } catch (err) {
      onNotify(err.message || String(err), "error");
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!incomingCheck) return;
    handleAnalyzeItem(incomingCheck);
    onClearIncoming();
  }, [incomingCheck]);

  const handlePasteClipboard = async () => {
    const text = await window.poeApi.readClipboardForPriceCheck();
    if (!text) {
      onNotify("Clipboard is empty. Hover an item in PoE and press Ctrl+C.", "warning");
      return;
    }
    setRawInput(text);
    await handleAnalyzeItem({ rawText: text });
  };

  const triggerManualSearch = (nextFilters = filters, nextOpts = searchOptions) => {
    const manualOpts = { ...nextOpts, manualSearch: true };
    setSearchOptions(manualOpts);
    runLivePrediction(parsedItem, nextFilters, manualOpts, checkGame);
  };

  const applyRangePreset = mode => {
    setPresetMode(mode);
    const factor = mode === "exact" ? 1 : mode === "quick" ? 0.9 : 0.8;
    const updated = filters.map(f => ({
      ...f,
      min:
        Number.isFinite(f.value) && f.value > 0
          ? Math.max(1, Math.floor(f.value * factor))
          : f.min,
      max: "",
    }));
    setFilters(updated);
    triggerManualSearch(updated, searchOptions);
  };

  const updateToolbarOption = (key, value) => {
    const nextOpts = { ...searchOptions, [key]: value, manualSearch: true };
    setSearchOptions(nextOpts);
    runLivePrediction(parsedItem, filters, nextOpts, checkGame);
  };

  const toggleProp = key => {
    setSearchOptions(prev => ({
      ...prev,
      [key]: { ...prev[key], enabled: !prev[key].enabled },
    }));
  };

  const updatePropVal = (key, field, val) => {
    setSearchOptions(prev => ({
      ...prev,
      [key]: { ...prev[key], enabled: true, [field]: val },
    }));
  };

  const toggleEquip = key => {
    setSearchOptions(prev => ({
      ...prev,
      equipment: {
        ...prev.equipment,
        [key]: { ...prev.equipment[key], enabled: !prev.equipment[key].enabled },
      },
    }));
  };

  const updateEquipVal = (key, field, val) => {
    setSearchOptions(prev => ({
      ...prev,
      equipment: {
        ...prev.equipment,
        [key]: { ...prev.equipment[key], enabled: true, [field]: val },
      },
    }));
  };

  const handleTrackLive = async () => {
    if (!result?.tradeUrl) return;
    try {
      await window.poeApi.addSearch({
        searchUrl: result.tradeUrl,
        name: parsedItem?.itemTitle || "Price Check Search",
      });
      onNotify(`Added "${parsedItem?.itemTitle || "search"}" to Live Snipe!`, "success");
    } catch (err) {
      onNotify(err.message || String(err), "error");
    }
  };

  const primaryFilters = useMemo(
    () =>
      filters
        .map((f, idx) => ({ ...f, _idx: idx }))
        .filter(f => f.enabled || (f.weight || 0) >= 65),
    [filters]
  );

  const hiddenFilters = useMemo(
    () =>
      filters
        .map((f, idx) => ({ ...f, _idx: idx }))
        .filter(f => !f.enabled && (f.weight || 0) < 65),
    [filters]
  );

  const rarityColor = getRarityColor(
    RARITY_TO_FRAME[parsedItem?.rarity] ?? 2
  );

  let dealVerdict = null;
  if (
    parsedItem?.listedPriceAmount &&
    result?.prediction?.fairBase > 0 &&
    result?.listedBasePrice > 0
  ) {
    const ratio = result.listedBasePrice / result.prediction.fairBase;
    if (ratio <= 0.78) {
      dealVerdict = {
        label: `UNDERPRICED (~${Math.round((1 - ratio) * 100)}% below fair)`,
        color: "success",
      };
    } else if (ratio >= 1.25) {
      dealVerdict = {
        label: `OVERPRICED (+${Math.round((ratio - 1) * 100)}% above fair)`,
        color: "warning",
      };
    } else {
      dealVerdict = { label: "FAIR MARKET PRICE", color: "info" };
    }
  }

  const renderRangeRow = (label, valueText, enabled, minVal, maxVal, onToggle, onMin, onMax) => (
    <Stack key={label} direction="row" alignItems="center" spacing={0.65} sx={{ py: 0.2 }}>
      <Box
        onClick={onToggle}
        sx={{
          flexGrow: 1,
          minWidth: 0,
          px: 0.9,
          py: 0.3,
          borderRadius: 0.75,
          cursor: "pointer",
          userSelect: "none",
          bgcolor: enabled ? "rgba(56, 189, 248, 0.16)" : "rgba(255, 255, 255, 0.03)",
          border: `1px solid ${enabled ? "rgba(56, 189, 248, 0.5)" : "rgba(255, 255, 255, 0.06)"}`,
        }}
      >
        <Typography variant="caption" sx={{ fontSize: 11.5, color: enabled ? "#e0f2fe" : "text.secondary" }} noWrap display="block">
          {label}: <b style={{ color: enabled ? "#38bdf8" : "#cbd5e1" }}>{valueText}</b>
        </Typography>
      </Box>
      <TextField
        size="small"
        type="number"
        placeholder="min"
        value={minVal}
        onChange={e => onMin(e.target.value)}
        onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
        sx={compactInputSx}
      />
      <TextField
        size="small"
        type="number"
        placeholder="max"
        value={maxVal}
        onChange={e => onMax(e.target.value)}
        onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
        sx={compactInputSx}
      />
    </Stack>
  );

  const renderFilterRow = f => {
    const tierStyle = getTierBadgeStyle(f.tier);
    return (
      <Stack key={f.statId} direction="row" alignItems="center" spacing={0.65} sx={{ py: 0.2 }}>
        {tierStyle && (
          <Box
            sx={{
              minWidth: 28,
              textAlign: "center",
              px: 0.45,
              py: 0.15,
              borderRadius: 0.6,
              fontSize: 9.5,
              fontWeight: 800,
              color: tierStyle.color,
              bgcolor: tierStyle.bg,
              border: `1px solid ${tierStyle.border}`,
              flexShrink: 0,
            }}
          >
            {f.tier}
          </Box>
        )}
        <Box
          onClick={() =>
            setFilters(prev =>
              prev.map((x, i) => (i === f._idx ? { ...x, enabled: !x.enabled } : x))
            )
          }
          sx={{
            flexGrow: 1,
            minWidth: 0,
            px: 0.9,
            py: 0.3,
            borderRadius: 0.75,
            cursor: "pointer",
            userSelect: "none",
            bgcolor: f.enabled
              ? f.isPseudo
                ? "rgba(74, 222, 128, 0.14)"
                : "rgba(96, 165, 250, 0.18)"
              : "rgba(255, 255, 255, 0.025)",
            border: `1px solid ${
              f.enabled
                ? f.isPseudo
                  ? "rgba(74, 222, 128, 0.45)"
                  : "rgba(96, 165, 250, 0.5)"
                : "rgba(255, 255, 255, 0.06)"
            }`,
            opacity: f.enabled ? 1 : 0.65,
          }}
        >
          <Typography variant="caption" sx={{ color: f.isPseudo ? "#4ade80" : "#93c5fd", fontSize: 11.5 }} noWrap display="block">
            {f.text}
          </Typography>
        </Box>
        <TextField
          size="small"
          type="number"
          placeholder="min"
          disabled={!Number.isFinite(f.value)}
          value={f.min ?? ""}
          onChange={e =>
            setFilters(prev =>
              prev.map((x, i) => (i === f._idx ? { ...x, enabled: true, min: e.target.value } : x))
            )
          }
          onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
          sx={compactInputSx}
        />
        <TextField
          size="small"
          type="number"
          placeholder="max"
          disabled={!Number.isFinite(f.value)}
          value={f.max ?? ""}
          onChange={e =>
            setFilters(prev =>
              prev.map((x, i) => (i === f._idx ? { ...x, enabled: true, max: e.target.value } : x))
            )
          }
          onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
          sx={compactInputSx}
        />
      </Stack>
    );
  };

  return (
    <Box sx={{ flexGrow: 1, display: "flex", minHeight: 0, overflow: "hidden" }}>
      {/* Left Column: Paste Input + Full Property & Mod Filters */}
      <Box
        sx={{
          width: 440,
          flexShrink: 0,
          borderRight: "1px solid rgba(255, 255, 255, 0.08)",
          bgcolor: "rgba(0, 0, 0, 0.18)",
          display: "flex",
          flexDirection: "column",
          height: "100%",
        }}
      >
        <Box sx={{ p: 1.5, borderBottom: "1px solid rgba(255, 255, 255, 0.06)" }}>
          <Stack direction="row" justifyContent="space-between" alignItems="center" mb={1}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
              Price Check &amp; Market Predictor
            </Typography>
            <Chip
              size="small"
              label={`${checkGame === "poe2" ? "PoE 2" : "PoE 1"} • ${currentLeague || "Standard"}`}
              color={checkGame === "poe2" ? "info" : "warning"}
              variant="outlined"
              sx={{ height: 20, fontSize: 10.5 }}
            />
          </Stack>

          <Stack direction="row" spacing={1}>
            <Button
              size="small"
              variant="contained"
              fullWidth
              startIcon={<ContentPasteIcon fontSize="small" />}
              onClick={handlePasteClipboard}
              disabled={loading}
            >
              Paste &amp; Price Check (Ctrl+C)
            </Button>
          </Stack>

          <TextField
            size="small"
            multiline
            rows={2}
            fullWidth
            placeholder="Or paste Path of Exile item text here (or press Ctrl+D in-game)..."
            value={rawInput}
            onChange={e => setRawInput(e.target.value)}
            sx={{ mt: 1 }}
            slotProps={{ input: { sx: { fontSize: 11.5 } } }}
          />
          {rawInput.trim() && (
            <Button
              size="small"
              variant="outlined"
              fullWidth
              sx={{ mt: 0.75 }}
              onClick={() => handleAnalyzeItem({ rawText: rawInput })}
              disabled={loading}
            >
              Analyze Pasted Item
            </Button>
          )}
        </Box>

        {/* Parsed Item + Interactive Filters */}
        <Box sx={{ flexGrow: 1, overflowY: "auto", p: 1.5 }}>
          {parsedItem ? (
            <Stack spacing={1}>
              <Paper sx={{ p: 1.25 }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, color: rarityColor }}>
                  {parsedItem.itemTitle}
                </Typography>
                <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ mt: 0.5 }}>
                  {parsedItem.baseTypeResolved && parsedItem.resolvedBaseType && (
                    <Chip size="small" variant="outlined" label={parsedItem.resolvedBaseType} sx={{ height: 19, fontSize: 10 }} />
                  )}
                  {parsedItem.weaponDps && (
                    <Chip size="small" color="info" label={`${parsedItem.weaponDps.totalDps} DPS`} sx={{ height: 19, fontSize: 10, fontWeight: 700 }} />
                  )}
                  {parsedItem.emptyPrefixes > 0 && (
                    <Chip size="small" color="success" variant="outlined" label={`${parsedItem.emptyPrefixes} Open Prefix`} sx={{ height: 19, fontSize: 10 }} />
                  )}
                  {parsedItem.emptySuffixes > 0 && (
                    <Chip size="small" color="success" variant="outlined" label={`${parsedItem.emptySuffixes} Open Suffix`} sx={{ height: 19, fontSize: 10 }} />
                  )}
                  {(parsedItem.dangerousMods || []).map(w => (
                    <Chip key={w} size="small" color="error" icon={<WarningAmberIcon sx={{ fontSize: 12 }} />} label={w} sx={{ height: 19, fontSize: 10 }} />
                  ))}
                </Stack>
              </Paper>

              <Paper sx={{ p: 1.1 }}>
                <Stack direction="row" spacing={0.75} alignItems="center" sx={{ mb: 0.6 }}>
                  <Select
                    size="small"
                    value={searchOptions.rarity}
                    onChange={e => updateToolbarOption("rarity", e.target.value)}
                    sx={{ height: 24, fontSize: 11, flex: 1 }}
                  >
                    <MenuItem value="any" sx={{ fontSize: 11 }}>Rarity: Any</MenuItem>
                    <MenuItem value="unique" sx={{ fontSize: 11 }}>Unique</MenuItem>
                    <MenuItem value="rare" sx={{ fontSize: 11 }}>Rare</MenuItem>
                    <MenuItem value="magic" sx={{ fontSize: 11 }}>Magic</MenuItem>
                    <MenuItem value="normal" sx={{ fontSize: 11 }}>Normal</MenuItem>
                  </Select>
                  <Select
                    size="small"
                    value={searchOptions.corrupted}
                    onChange={e => updateToolbarOption("corrupted", e.target.value)}
                    sx={{ height: 24, fontSize: 11, flex: 1 }}
                  >
                    <MenuItem value="any" sx={{ fontSize: 11 }}>Corrupt: Any</MenuItem>
                    <MenuItem value="false" sx={{ fontSize: 11 }}>Modifiable</MenuItem>
                    <MenuItem value="true" sx={{ fontSize: 11 }}>Corrupted</MenuItem>
                  </Select>
                </Stack>

                {parsedItem.ilvl !== null &&
                  renderRangeRow("Item Level", parsedItem.ilvl, searchOptions.ilvl.enabled, searchOptions.ilvl.min, searchOptions.ilvl.max, () => toggleProp("ilvl"), v => updatePropVal("ilvl", "min", v), v => updatePropVal("ilvl", "max", v))}
                {parsedItem.reqLevel !== null &&
                  renderRangeRow("Requires Level", parsedItem.reqLevel, searchOptions.reqLevel.enabled, searchOptions.reqLevel.min, searchOptions.reqLevel.max, () => toggleProp("reqLevel"), v => updatePropVal("reqLevel", "min", v), v => updatePropVal("reqLevel", "max", v))}
                {parsedItem.armour !== null &&
                  renderRangeRow("Armour", parsedItem.armour, searchOptions.equipment.armour.enabled, searchOptions.equipment.armour.min, searchOptions.equipment.armour.max, () => toggleEquip("armour"), v => updateEquipVal("armour", "min", v), v => updateEquipVal("armour", "max", v))}
                {parsedItem.evasion !== null &&
                  renderRangeRow("Evasion", parsedItem.evasion, searchOptions.equipment.evasion.enabled, searchOptions.equipment.evasion.min, searchOptions.equipment.evasion.max, () => toggleEquip("evasion"), v => updateEquipVal("evasion", "min", v), v => updateEquipVal("evasion", "max", v))}
                {parsedItem.energyShield !== null &&
                  renderRangeRow("Energy Shield", parsedItem.energyShield, searchOptions.equipment.energyShield.enabled, searchOptions.equipment.energyShield.min, searchOptions.equipment.energyShield.max, () => toggleEquip("energyShield"), v => updateEquipVal("energyShield", "min", v), v => updateEquipVal("energyShield", "max", v))}
                {parsedItem.spiritBase !== null && checkGame === "poe2" &&
                  renderRangeRow("Spirit", parsedItem.spiritBase, searchOptions.equipment.spirit.enabled, searchOptions.equipment.spirit.min, searchOptions.equipment.spirit.max, () => toggleEquip("spirit"), v => updateEquipVal("spirit", "min", v), v => updateEquipVal("spirit", "max", v))}
                {parsedItem.weaponDps &&
                  renderRangeRow("Total DPS", parsedItem.weaponDps.totalDps, searchOptions.equipment.dps.enabled, searchOptions.equipment.dps.min, searchOptions.equipment.dps.max, () => toggleEquip("dps"), v => updateEquipVal("dps", "min", v), v => updateEquipVal("dps", "max", v))}

                {primaryFilters.length > 0 && <Box sx={{ mt: 0.6 }}>{primaryFilters.map(renderFilterRow)}</Box>}

                {hiddenFilters.length > 0 && (
                  <Box sx={{ mt: 0.4 }}>
                    <Button
                      size="small"
                      color="inherit"
                      onClick={() => setShowHiddenMods(prev => !prev)}
                      endIcon={showHiddenMods ? <ExpandLessIcon fontSize="small" /> : <ExpandMoreIcon fontSize="small" />}
                      sx={{ fontSize: 10.5, py: 0.15, px: 0.5, color: "text.secondary" }}
                    >
                      Show {hiddenFilters.length} Hidden Mod{hiddenFilters.length > 1 ? "s" : ""}
                    </Button>
                    <Collapse in={showHiddenMods}>
                      <Box sx={{ mt: 0.25 }}>{hiddenFilters.map(renderFilterRow)}</Box>
                    </Collapse>
                  </Box>
                )}

                <Stack direction="row" spacing={0.6} alignItems="center" justifyContent="space-between" sx={{ mt: 0.9, pt: 0.75, borderTop: "1px solid rgba(255,255,255,0.06)" }}>
                  <Stack direction="row" spacing={0.5}>
                    {[
                      { id: "exact", label: "Exact" },
                      { id: "quick", label: "Quick (-10%)" },
                      { id: "broad", label: "Broad (-20%)" },
                    ].map(p => (
                      <Chip
                        key={p.id}
                        size="small"
                        label={p.label}
                        onClick={() => applyRangePreset(p.id)}
                        color={presetMode === p.id ? "primary" : "default"}
                        variant={presetMode === p.id ? "filled" : "outlined"}
                        sx={{ height: 22, fontSize: 10.5, cursor: "pointer" }}
                      />
                    ))}
                  </Stack>
                  <Button
                    size="small"
                    variant="contained"
                    startIcon={<SearchIcon sx={{ fontSize: 14 }} />}
                    onClick={() => triggerManualSearch()}
                    disabled={loading}
                    sx={{ height: 25, fontSize: 11 }}
                  >
                    Search
                  </Button>
                </Stack>
              </Paper>
            </Stack>
          ) : (
            <Alert severity="info" variant="outlined" sx={{ fontSize: 12 }}>
              Hover any item in <b>PoE 1</b> or <b>PoE 2</b> and press <b>Ctrl + D</b> for the floating overlay, or press <b>Ctrl + C</b> and click <b>Paste &amp; Price Check</b>.
            </Alert>
          )}
        </Box>
      </Box>

      {/* Right Column: Predicted Value + Histogram + Drivers + Live Toolbar + Compact Table */}
      <Box sx={{ flexGrow: 1, overflowY: "auto", p: 2 }}>
        {loading ? (
          <Stack alignItems="center" justifyContent="center" spacing={1.5} sx={{ height: "60%" }}>
            <CircularProgress size={32} />
            <Typography variant="body2" color="text.secondary">
              Querying live {checkGame.toUpperCase()} market &amp; comparing rolls...
            </Typography>
          </Stack>
        ) : result ? (
          <Stack spacing={1.5}>
            <Paper sx={{ p: 2 }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1.5}>
                <Stack direction="row" spacing={1.5} alignItems="center">
                  <PriceBadge
                    item={{
                      priceAmount: result.prediction.fair.amount,
                      priceCurrency: result.prediction.fair.currency,
                    }}
                    currencyMap={currencyMap}
                  />
                  <Box>
                    <Typography variant="body2" color="text.secondary">
                      Est. Range: <b>{result.prediction.low.display}</b> – <b>{result.prediction.high.display}</b>
                    </Typography>
                    <Typography variant="caption" color="text.secondary">
                      {result.prediction.confidence} Confidence • {result.total} live listings
                      {result.relaxed ? " • Auto-relaxed" : ""}
                      {result.rates?.divine
                        ? ` • 1 Div = ${Math.round(result.rates.divine)} ${checkGame === "poe2" ? "Ex" : "c"}`
                        : ""}
                    </Typography>
                  </Box>
                </Stack>

                <Stack direction="row" spacing={0.75} alignItems="center">
                  {dealVerdict && <Chip size="small" color={dealVerdict.color} label={dealVerdict.label} />}
                  {result.tradeUrl && (
                    <>
                      <Button size="small" variant="contained" startIcon={<BoltIcon fontSize="small" />} onClick={handleTrackLive}>
                        Track Live
                      </Button>
                      <Button size="small" variant="outlined" startIcon={<OpenInNewIcon fontSize="small" />} onClick={() => window.poeApi.openExternal(result.tradeUrl)}>
                        Chrome
                      </Button>
                    </>
                  )}
                </Stack>
              </Stack>

              {result.prediction.histogram?.length > 1 && (
                <Stack direction="row" spacing={0.75} alignItems="flex-end" sx={{ height: 48, mt: 1.5 }}>
                  {result.prediction.histogram.map((b, bi) => (
                    <Tooltip key={bi} title={`${b.count} listing(s) around ${b.label}`}>
                      <Box sx={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
                        <Box
                          sx={{
                            width: "100%",
                            height: `${Math.max(10, Math.round((b.pct / 100) * 32))}px`,
                            borderRadius: "3px 3px 0 0",
                            bgcolor: b.isMedianBucket ? "primary.main" : "rgba(148, 163, 184, 0.32)",
                          }}
                        />
                        <Typography variant="caption" sx={{ fontSize: 10, color: "text.secondary" }} noWrap>
                          {b.label}
                        </Typography>
                      </Box>
                    </Tooltip>
                  ))}
                </Stack>
              )}

              {result.prediction.drivers?.length > 0 && (
                <Stack direction="row" spacing={0.6} flexWrap="wrap" useFlexGap sx={{ mt: 1.25 }}>
                  {result.prediction.drivers.map((d, di) => (
                    <Tooltip key={di} title={d.detail || ""}>
                      <Chip
                        size="small"
                        icon={d.impact === "up" ? <TrendingUpIcon sx={{ fontSize: 12 }} /> : <TrendingDownIcon sx={{ fontSize: 12 }} />}
                        label={d.label}
                        color={d.impact === "up" ? "success" : "warning"}
                        variant="outlined"
                        sx={{ height: 22, fontSize: 11 }}
                      />
                    </Tooltip>
                  ))}
                </Stack>
              )}
            </Paper>

            {/* Live Market Toolbar */}
            <Stack direction="row" spacing={1} alignItems="center">
              <Select size="small" value={searchOptions.currency} onChange={e => updateToolbarOption("currency", e.target.value)} sx={{ height: 30, fontSize: 12, minWidth: 140 }}>
                <MenuItem value="any" sx={{ fontSize: 12 }}>Any Currency</MenuItem>
                <MenuItem value="exalted" sx={{ fontSize: 12 }}>Exalted Orb</MenuItem>
                <MenuItem value="chaos" sx={{ fontSize: 12 }}>Chaos Orb</MenuItem>
                <MenuItem value="divine" sx={{ fontSize: 12 }}>Divine Orb</MenuItem>
              </Select>
              <Select size="small" value={searchOptions.status} onChange={e => updateToolbarOption("status", e.target.value)} sx={{ height: 30, fontSize: 12, minWidth: 145 }}>
                {checkGame === "poe2" && <MenuItem value="securable" sx={{ fontSize: 12 }}>Instant Buyout</MenuItem>}
                <MenuItem value="online" sx={{ fontSize: 12 }}>Online Only</MenuItem>
                <MenuItem value="any" sx={{ fontSize: 12 }}>Any Status</MenuItem>
              </Select>
              <Select size="small" value={searchOptions.indexed} onChange={e => updateToolbarOption("indexed", e.target.value)} sx={{ height: 30, fontSize: 12, minWidth: 130 }}>
                <MenuItem value="any" sx={{ fontSize: 12 }}>Any Time</MenuItem>
                <MenuItem value="1hour" sx={{ fontSize: 12 }}>1 Hour</MenuItem>
                <MenuItem value="3hours" sx={{ fontSize: 12 }}>3 Hours</MenuItem>
                <MenuItem value="12hours" sx={{ fontSize: 12 }}>12 Hours</MenuItem>
                <MenuItem value="1day" sx={{ fontSize: 12 }}>1 Day</MenuItem>
                <MenuItem value="3days" sx={{ fontSize: 12 }}>3 Days</MenuItem>
                <MenuItem value="1week" sx={{ fontSize: 12 }}>1 Week</MenuItem>
              </Select>
              <Tooltip title="Refresh listings">
                <IconButton size="small" onClick={() => triggerManualSearch()} sx={{ border: "1px solid rgba(255,255,255,0.12)" }}>
                  <RefreshIcon fontSize="small" />
                </IconButton>
              </Tooltip>
            </Stack>

            {/* Compact Scannable Listings Table */}
            <Paper sx={{ overflow: "hidden" }}>
              <Stack direction="row" alignItems="center" sx={{ px: 1.25, py: 0.65, bgcolor: "rgba(255,255,255,0.04)", borderBottom: "1px solid rgba(255,255,255,0.08)" }}>
                <Box sx={{ width: 32 }} />
                <Typography variant="caption" color="text.secondary" sx={{ width: 130, fontWeight: 700 }}>Price</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ width: 52, fontWeight: 700 }}>iLvl</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ flexGrow: 1, fontWeight: 700 }}>Account</Typography>
                <Typography variant="caption" color="text.secondary" sx={{ width: 72, fontWeight: 700, textAlign: "right" }}>Listed</Typography>
                <Box sx={{ width: 64 }} />
              </Stack>

              {result.prediction.comparables.length === 0 ? (
                <Typography variant="body2" color="text.secondary" sx={{ p: 2, textAlign: "center" }}>
                  No comparable listings found. Try Broad (-20%) or Any Currency.
                </Typography>
              ) : (
                result.prediction.comparables.map((comp, idx) => {
                  const isExpanded = expandedRow === idx;
                  return (
                    <Box key={comp.itemHash || idx} sx={{ borderBottom: "1px solid rgba(255,255,255,0.05)", "&:last-child": { borderBottom: "none" } }}>
                      <Stack direction="row" alignItems="center" sx={{ px: 1.25, py: 0.55, bgcolor: isExpanded ? "rgba(56, 189, 248, 0.08)" : "transparent", "&:hover": { bgcolor: "rgba(255,255,255,0.04)" } }}>
                        <Box sx={{ width: 32 }}>
                          <IconButton size="small" onClick={() => setExpandedRow(isExpanded ? null : idx)} sx={{ p: 0.3 }}>
                            <VisibilityIcon sx={{ fontSize: 15, color: isExpanded ? "primary.main" : "text.secondary" }} />
                          </IconButton>
                        </Box>
                        <Box sx={{ width: 130 }}>
                          <PriceBadge item={comp} currencyMap={currencyMap} compact />
                        </Box>
                        <Typography variant="caption" sx={{ width: 52 }}>{comp.ilvl ?? "—"}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ flexGrow: 1 }} noWrap>{comp.seller || "Unknown"}</Typography>
                        <Typography variant="caption" color="text.secondary" sx={{ width: 72, textAlign: "right" }}>{formatAge(comp.indexed)}</Typography>
                        <Box sx={{ width: 64, display: "flex", justifyContent: "flex-end", gap: 0.3 }}>
                          {comp.hideoutToken && (
                            <Tooltip title="Travel to seller hideout">
                              <IconButton
                                size="small"
                                color="primary"
                                onClick={() =>
                                  window.poeApi
                                    .travelToHideout({
                                      game: checkGame,
                                      token: comp.hideoutToken,
                                    })
                                    .then(() => onNotify(`Hideout teleport sent (${comp.seller || "seller"}).`, "success"))
                                    .catch(err => onNotify(err.message || String(err), "error"))
                                }
                              >
                                <HomeIcon sx={{ fontSize: 15 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                          {comp.whisperMessage && (
                            <Tooltip title="Copy whisper">
                              <IconButton
                                size="small"
                                onClick={() => {
                                  window.poeApi.copyToClipboard(comp.whisperMessage);
                                  onNotify("Whisper copied to clipboard.", "success");
                                }}
                              >
                                <ContentCopyIcon sx={{ fontSize: 14 }} />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      </Stack>

                      <Collapse in={isExpanded}>
                        <Box sx={{ px: 2, py: 1, bgcolor: "rgba(0,0,0,0.28)" }}>
                          <Typography variant="caption" sx={{ fontWeight: 700, color: getRarityColor(comp.frameType), display: "block" }}>
                            {comp.itemTitle}
                          </Typography>
                          <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ my: 0.5 }}>
                            {comp.diff.better.map((b, bi) => (
                              <Chip key={`b-${bi}`} size="small" icon={<TrendingUpIcon sx={{ fontSize: 11 }} />} label={`Yours: ${b}`} color="success" variant="outlined" sx={{ height: 19, fontSize: 10.5 }} />
                            ))}
                            {comp.diff.worse.map((w, wi) => (
                              <Chip key={`w-${wi}`} size="small" icon={<TrendingDownIcon sx={{ fontSize: 11 }} />} label={w} color="warning" variant="outlined" sx={{ height: 19, fontSize: 10.5 }} />
                            ))}
                          </Stack>
                          {(comp.mods || []).slice(0, 8).map((m, mi) => (
                            <Typography key={mi} variant="caption" display="block" sx={{ color: "#93c5fd", fontSize: 11 }}>
                              {m}
                            </Typography>
                          ))}
                        </Box>
                      </Collapse>
                    </Box>
                  );
                })
              )}
            </Paper>
          </Stack>
        ) : (
          <Stack alignItems="center" justifyContent="center" spacing={1.5} sx={{ height: "65%", opacity: 0.65 }}>
            <AutoGraphIcon sx={{ fontSize: 48, color: "primary.main" }} />
            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>
              Market-Backed Price Check &amp; Predictor
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ maxWidth: 460, textAlign: "center" }}>
              Hover an item in-game and press <b>Ctrl + D</b>, or click <b>Paste &amp; Price Check</b>. Filter by rarity, iLvl, defences, mod tiers, currency, and listed time — or turn any search into a Live Snipe in 1 click.
            </Typography>
          </Stack>
        )}
      </Box>
    </Box>
  );
}
