import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  CircularProgress,
  Collapse,
  CssBaseline,
  IconButton,
  Stack,
  ThemeProvider,
  Tooltip,
  Typography,
} from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import SearchIcon from "@mui/icons-material/Search";
import RefreshIcon from "@mui/icons-material/Refresh";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import TrendingUpIcon from "@mui/icons-material/TrendingUp";
import TrendingDownIcon from "@mui/icons-material/TrendingDown";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import ExpandLessIcon from "@mui/icons-material/ExpandLess";
import VisibilityIcon from "@mui/icons-material/Visibility";
import HomeIcon from "@mui/icons-material/Home";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import BoltIcon from "@mui/icons-material/Bolt";
import { createGameTheme, getRarityColor } from "../theme.js";

const RARITY_TO_FRAME = {
  Normal: 0,
  Magic: 1,
  Rare: 2,
  Unique: 3,
  Gem: 4,
  Currency: 5,
};

// Warm obsidian-gold PoE-native palette (low glare, easy on the eyes)
const C = {
  bg: "#111013",
  panel: "#17151a",
  rowHover: "#211e25",
  zebra: "rgba(255, 255, 255, 0.018)",
  border: "rgba(200, 170, 110, 0.16)",
  borderSoft: "rgba(255, 255, 255, 0.06)",
  gold: "#c8aa6e",
  goldDim: "rgba(200, 170, 110, 0.22)",
  text: "#e5dfd3",
  muted: "#9b9488",
  modBlue: "#88a8e8",
  modBlueBg: "rgba(110, 148, 224, 0.15)",
  modBlueBorder: "rgba(136, 168, 232, 0.42)",
  pseudoGreen: "#74c991",
  pseudoBg: "rgba(116, 201, 145, 0.13)",
  pseudoBorder: "rgba(116, 201, 145, 0.38)",
  danger: "#e06c6c",
  inputBg: "#0d0c0f",
};

const formatAge = iso => {
  if (!iso) return "—";
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 60) return `${diffSec}s`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86400)}d`;
};

const getTierColor = tier => {
  if (!tier) return null;
  const t = String(tier).toUpperCase();
  if (t.startsWith("P")) return "#e07a7a";
  if (t.startsWith("S")) return "#7cb8e8";
  if (t === "IMP") return "#d9b76c";
  if (t === "ENC") return "#bfa0e8";
  return "#9b9488";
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

const slimNumInputStyle = {
  width: 44,
  height: 21,
  background: C.inputBg,
  color: C.text,
  border: `1px solid ${C.borderSoft}`,
  borderRadius: 3,
  fontSize: 11,
  textAlign: "center",
  outline: "none",
  padding: "0 3px",
  fontFamily: "inherit",
};

const slimSelectStyle = {
  height: 23,
  background: C.inputBg,
  color: C.text,
  border: `1px solid ${C.borderSoft}`,
  borderRadius: 3,
  fontSize: 11,
  padding: "0 5px",
  outline: "none",
  cursor: "pointer",
  fontFamily: "inherit",
};

const InlinePrice = ({ amount, currency, currencyMap, large = false }) => {
  const key = String(currency || "").toLowerCase();
  const meta = currencyMap?.[key];
  const label = meta?.text || currency || "";
  return (
    <Stack direction="row" spacing={0.5} alignItems="center" sx={{ display: "inline-flex" }}>
      <Typography
        component="span"
        sx={{
          fontWeight: 700,
          fontSize: large ? 17 : 12,
          color: key === "divine" ? "#f2d28b" : C.text,
          lineHeight: 1,
        }}
      >
        {amount}×
      </Typography>
      {meta?.image ? (
        <Tooltip title={label}>
          <Box
            component="img"
            src={meta.image}
            alt={label}
            sx={{ width: large ? 22 : 16, height: large ? 22 : 16, objectFit: "contain" }}
          />
        </Tooltip>
      ) : (
        <Typography
          component="span"
          sx={{ fontSize: large ? 13 : 11, color: C.gold, fontWeight: 600 }}
        >
          {label}
        </Typography>
      )}
    </Stack>
  );
};

export default function OverlayPriceCheck() {
  const [game, setGame] = useState("poe2");
  const [leagues, setLeagues] = useState({ poe1: "Standard", poe2: "Standard" });
  const [currencyMaps, setCurrencyMaps] = useState({ poe1: {}, poe2: {} });
  const [parsedItem, setParsedItem] = useState(null);
  const [filters, setFilters] = useState([]);
  const [searchOptions, setSearchOptions] = useState(() =>
    buildDefaultSearchOptions(null, "poe2")
  );
  const [presetMode, setPresetMode] = useState("quick");
  const [showHiddenMods, setShowHiddenMods] = useState(false);
  const [showDetails, setShowDetails] = useState(false);
  const [expandedRow, setExpandedRow] = useState(null);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusNote, setStatusNote] = useState("");

  const leaguesRef = useRef(leagues);
  leaguesRef.current = leagues;
  const gameRef = useRef(game);
  gameRef.current = game;
  const leaguesReadyRef = useRef(null);

  const theme = useMemo(() => createGameTheme(game), [game]);

  useEffect(() => {
    const onKeyDown = e => {
      if (e.key === "Escape") {
        window.poeApi.hideOverlay();
      }
    };
    window.addEventListener("keydown", onKeyDown);

    leaguesReadyRef.current = Promise.all([
      window.poeApi.getCurrencies("poe1").catch(() => ({})),
      window.poeApi.getCurrencies("poe2").catch(() => ({})),
      window.poeApi.getLeagues("poe1").catch(() => []),
      window.poeApi.getLeagues("poe2").catch(() => []),
    ]).then(([c1, c2, l1, l2]) => {
      setCurrencyMaps({ poe1: c1 || {}, poe2: c2 || {} });
      const pickMain = list => {
        if (!Array.isArray(list) || list.length === 0) return "Standard";
        const ch = list.find(
          l =>
            l?.id &&
            !/^(standard|hardcore|ssf|ruthless)/i.test(l.id) &&
            !/hardcore/i.test(l.id)
        );
        return ch?.id || list[0]?.id || "Standard";
      };
      const resolved = { poe1: pickMain(l1), poe2: pickMain(l2) };
      leaguesRef.current = resolved;
      setLeagues(resolved);
      return resolved;
    });

    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const runSearch = async (itemObj, filterList, optsObj, targetGame, targetLeague) => {
    if (!itemObj) return;
    setLoading(true);
    setErrorMsg("");
    setStatusNote("");
    setExpandedRow(null);
    try {
      const res = await window.poeApi.runPriceCheck({
        game: targetGame,
        league: targetLeague || "Standard",
        parsedItem: itemObj,
        customFilters: filterList,
        searchOptions: optsObj,
      });
      setResult(res);
    } catch (err) {
      setErrorMsg(err.message || String(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const handleIncomingPayload = async payload => {
      if (!payload) return;
      setLoading(true);
      setResult(null);
      setErrorMsg("");
      setStatusNote("");
      setShowHiddenMods(false);
      setShowDetails(false);
      setExpandedRow(null);
      setPresetMode("quick");
      try {
        const prep = await window.poeApi.parsePriceCheck({
          rawText: payload?.rawText || "",
          fallbackGame: payload?.preferredGame || gameRef.current,
        });
        if (!prep?.parsedItem) {
          setErrorMsg("No valid Path of Exile item copied.");
          setLoading(false);
          return;
        }
        const resolvedGame = prep.game || payload?.preferredGame || "poe2";
        const initialOpts = buildDefaultSearchOptions(prep.parsedItem, resolvedGame);
        const initialFilters = (prep.matchedStats || []).map(m => ({
          ...m,
          min:
            Number.isFinite(m.value) && m.value > 0
              ? Math.max(1, Math.floor(m.value * 0.9))
              : "",
          max: "",
        }));

        setGame(resolvedGame);
        setParsedItem(prep.parsedItem);
        setSearchOptions(initialOpts);
        setFilters(initialFilters);

        if (leaguesReadyRef.current) {
          await leaguesReadyRef.current;
        }

        await runSearch(
          prep.parsedItem,
          initialFilters,
          initialOpts,
          resolvedGame,
          leaguesRef.current[resolvedGame] || "Standard"
        );
      } catch (err) {
        setErrorMsg(err.message || String(err));
        setLoading(false);
      }
    };

    const unsub = window.poeApi.onPriceCheckTriggered(handleIncomingPayload);
    if (typeof window.poeApi.overlayReady === "function") {
      window.poeApi
        .overlayReady()
        .then(pending => {
          if (pending) handleIncomingPayload(pending);
        })
        .catch(() => {});
    }
    return unsub;
  }, []);

  const triggerManualSearch = (nextFilters = filters, nextOpts = searchOptions) => {
    const manualOpts = { ...nextOpts, manualSearch: true };
    setSearchOptions(manualOpts);
    runSearch(parsedItem, nextFilters, manualOpts, game, leagues[game] || "Standard");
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
    runSearch(parsedItem, filters, nextOpts, game, leagues[game] || "Standard");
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

  const handleTravelHideout = async comp => {
    if (!comp?.hideoutToken) return;
    setStatusNote("");
    try {
      await window.poeApi.travelToHideout({
        game,
        token: comp.hideoutToken,
      });
      setStatusNote(`Teleporting to ${comp.seller || "seller"}'s hideout...`);
    } catch (err) {
      setStatusNote(`Hideout failed: ${err.message || String(err)}`);
    }
  };

  const handleCopyWhisper = async comp => {
    if (!comp?.whisperMessage) return;
    await window.poeApi.copyToClipboard(comp.whisperMessage);
    setStatusNote(`Whisper copied (${comp.seller || "seller"})`);
  };

  const handleTrackLive = async () => {
    if (!result?.tradeUrl) return;
    try {
      await window.poeApi.addSearch({
        searchUrl: result.tradeUrl,
        name: parsedItem?.itemTitle || "Price Check Search",
      });
      setStatusNote(`Added "${parsedItem?.itemTitle || "search"}" to Live Snipe.`);
    } catch (err) {
      setStatusNote(`Track Live failed: ${err.message || String(err)}`);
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

  const rarityColor = getRarityColor(RARITY_TO_FRAME[parsedItem?.rarity] ?? 2);
  const currencyMap = currencyMaps[game] || {};

  const renderCompactPropRow = (label, valText, enabled, minVal, maxVal, onToggle, onMin, onMax) => (
    <Stack key={label} direction="row" alignItems="center" spacing={0.5} sx={{ height: 23 }}>
      <Box
        onClick={onToggle}
        sx={{
          flexGrow: 1,
          minWidth: 0,
          px: 0.75,
          height: 21,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          borderRadius: 0.5,
          cursor: "pointer",
          userSelect: "none",
          bgcolor: enabled ? C.goldDim : "transparent",
          border: `1px solid ${enabled ? C.gold : "transparent"}`,
          "&:hover": { bgcolor: C.rowHover },
        }}
      >
        <Typography sx={{ fontSize: 11, color: enabled ? C.text : C.muted }} noWrap>
          {label}
        </Typography>
        <Typography sx={{ fontSize: 11, fontWeight: 700, color: enabled ? C.gold : C.text, ml: 0.5 }}>
          {valText}
        </Typography>
      </Box>
      <input
        type="number"
        placeholder="min"
        value={minVal}
        onChange={e => onMin(e.target.value)}
        onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
        style={slimNumInputStyle}
      />
      <input
        type="number"
        placeholder="max"
        value={maxVal}
        onChange={e => onMax(e.target.value)}
        onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
        style={slimNumInputStyle}
      />
    </Stack>
  );

  const renderCompactModRow = f => {
    const tierCol = getTierColor(f.tier);
    return (
      <Stack key={f.statId} direction="row" alignItems="center" spacing={0.5} sx={{ height: 24 }}>
        <Box
          onClick={() =>
            setFilters(prev =>
              prev.map((x, i) => (i === f._idx ? { ...x, enabled: !x.enabled } : x))
            )
          }
          sx={{
            flexGrow: 1,
            minWidth: 0,
            px: 0.7,
            height: 22,
            display: "flex",
            alignItems: "center",
            gap: 0.6,
            borderRadius: 0.5,
            cursor: "pointer",
            userSelect: "none",
            bgcolor: f.enabled
              ? f.isPseudo
                ? C.pseudoBg
                : C.modBlueBg
              : "transparent",
            border: `1px solid ${
              f.enabled
                ? f.isPseudo
                  ? C.pseudoBorder
                  : C.modBlueBorder
                : "rgba(255,255,255,0.04)"
            }`,
            opacity: f.enabled ? 1 : 0.6,
            "&:hover": { opacity: 1, bgcolor: C.rowHover },
          }}
        >
          {f.tier && (
            <Typography
              component="span"
              sx={{
                fontSize: 9.5,
                fontWeight: 800,
                color: tierCol,
                minWidth: 20,
                flexShrink: 0,
              }}
            >
              {f.tier}
            </Typography>
          )}
          <Typography
            sx={{
              fontSize: 11,
              color: f.isPseudo ? C.pseudoGreen : C.modBlue,
              fontWeight: f.enabled ? 600 : 400,
            }}
            noWrap
          >
            {f.text}
          </Typography>
        </Box>
        <input
          type="number"
          placeholder="min"
          disabled={!Number.isFinite(f.value)}
          value={f.min ?? ""}
          onChange={e =>
            setFilters(prev =>
              prev.map((x, i) =>
                i === f._idx ? { ...x, enabled: true, min: e.target.value } : x
              )
            )
          }
          onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
          style={{ ...slimNumInputStyle, opacity: Number.isFinite(f.value) ? 1 : 0.3 }}
        />
        <input
          type="number"
          placeholder="max"
          disabled={!Number.isFinite(f.value)}
          value={f.max ?? ""}
          onChange={e =>
            setFilters(prev =>
              prev.map((x, i) =>
                i === f._idx ? { ...x, enabled: true, max: e.target.value } : x
              )
            )
          }
          onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
          style={{ ...slimNumInputStyle, opacity: Number.isFinite(f.value) ? 1 : 0.3 }}
        />
      </Stack>
    );
  };

  const hasBreakdown =
    result &&
    ((result.prediction.histogram?.length || 0) > 1 ||
      (result.prediction.drivers?.length || 0) > 0);

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box
        sx={{
          height: "100vh",
          display: "flex",
          flexDirection: "column",
          bgcolor: C.bg,
          color: C.text,
          border: `1px solid ${C.border}`,
          overflow: "hidden",
        }}
      >
        {/* Ultra-Slim Draggable Top Bar */}
        <Stack
          direction="row"
          justifyContent="space-between"
          alignItems="center"
          sx={{
            height: 26,
            px: 1.1,
            bgcolor: "#0c0b0e",
            borderBottom: `1px solid ${C.borderSoft}`,
            WebkitAppRegion: "drag",
            flexShrink: 0,
          }}
        >
          <Stack direction="row" spacing={0.75} alignItems="center" sx={{ minWidth: 0 }}>
            <Typography sx={{ fontSize: 10.5, fontWeight: 700, color: C.gold, letterSpacing: "0.03em" }}>
              POE KIT
            </Typography>
            <Typography sx={{ fontSize: 10.5, color: C.muted }} noWrap>
              {game === "poe2" ? "PoE 2" : "PoE 1"} • {leagues[game] || "Standard"}
            </Typography>
          </Stack>
          <Stack direction="row" spacing={0.5} alignItems="center" sx={{ WebkitAppRegion: "no-drag" }}>
            <Typography sx={{ fontSize: 9.5, color: C.muted }}>ESC</Typography>
            <IconButton size="small" onClick={() => window.poeApi.hideOverlay()} sx={{ p: 0.2, color: C.muted }}>
              <CloseIcon sx={{ fontSize: 14 }} />
            </IconButton>
          </Stack>
        </Stack>

        {/* Scrollable Content */}
        <Box sx={{ flexGrow: 1, overflowY: "auto", px: 1.1, py: 0.9 }}>
          {/* PoE-Style Centered Item Banner */}
          {parsedItem && (
            <Box
              sx={{
                textAlign: "center",
                pb: 0.7,
                mb: 0.7,
                borderBottom: `1px solid ${C.border}`,
              }}
            >
              <Typography
                sx={{
                  fontSize: 13.5,
                  fontWeight: 700,
                  color: rarityColor,
                  letterSpacing: "0.02em",
                  lineHeight: 1.25,
                }}
                noWrap
              >
                {parsedItem.itemTitle}
              </Typography>

              {/* Inline Subtle Sub-Info: Base, Open Affixes, DPS, Danger */}
              <Stack
                direction="row"
                spacing={0.6}
                justifyContent="center"
                flexWrap="wrap"
                useFlexGap
                sx={{ mt: 0.35 }}
              >
                {parsedItem.baseTypeResolved && parsedItem.resolvedBaseType && (
                  <Typography sx={{ fontSize: 10, color: C.gold, px: 0.6, py: 0.1, borderRadius: 0.5, bgcolor: C.goldDim }}>
                    {parsedItem.resolvedBaseType}
                  </Typography>
                )}
                {parsedItem.weaponDps && (
                  <Typography sx={{ fontSize: 10, color: C.modBlue, px: 0.6, py: 0.1, borderRadius: 0.5, bgcolor: C.modBlueBg }}>
                    {parsedItem.weaponDps.totalDps} DPS
                    {parsedItem.weaponDps.pDps > 0 ? ` (${parsedItem.weaponDps.pDps}p)` : ""}
                  </Typography>
                )}
                {parsedItem.emptyPrefixes > 0 && (
                  <Typography sx={{ fontSize: 10, color: C.pseudoGreen }}>
                    {parsedItem.emptyPrefixes} Open P
                  </Typography>
                )}
                {parsedItem.emptySuffixes > 0 && (
                  <Typography sx={{ fontSize: 10, color: C.pseudoGreen }}>
                    {parsedItem.emptySuffixes} Open S
                  </Typography>
                )}
                {(parsedItem.dangerousMods || []).map(w => (
                  <Stack key={w} direction="row" spacing={0.25} alignItems="center" sx={{ color: C.danger }}>
                    <WarningAmberIcon sx={{ fontSize: 11 }} />
                    <Typography sx={{ fontSize: 10, fontWeight: 700 }}>{w}</Typography>
                  </Stack>
                ))}
              </Stack>
            </Box>
          )}

          {errorMsg && (
            <Typography sx={{ fontSize: 11, color: C.danger, mb: 0.75 }}>{errorMsg}</Typography>
          )}
          {statusNote && (
            <Typography sx={{ fontSize: 11, color: C.gold, mb: 0.6 }}>{statusNote}</Typography>
          )}

          {/* Compact Property & Mod Filter Block */}
          {parsedItem && (
            <Box sx={{ bgcolor: C.panel, border: `1px solid ${C.borderSoft}`, borderRadius: 1, p: 0.75, mb: 0.85 }}>
              {/* Property Rows */}
              <Stack spacing={0.25}>
                {parsedItem.ilvl !== null &&
                  renderCompactPropRow("Item Level", parsedItem.ilvl, searchOptions.ilvl.enabled, searchOptions.ilvl.min, searchOptions.ilvl.max, () => toggleProp("ilvl"), v => updatePropVal("ilvl", "min", v), v => updatePropVal("ilvl", "max", v))}
                {parsedItem.reqLevel !== null &&
                  renderCompactPropRow("Req Level", parsedItem.reqLevel, searchOptions.reqLevel.enabled, searchOptions.reqLevel.min, searchOptions.reqLevel.max, () => toggleProp("reqLevel"), v => updatePropVal("reqLevel", "min", v), v => updatePropVal("reqLevel", "max", v))}
                {parsedItem.armour !== null &&
                  renderCompactPropRow("Armour", parsedItem.armour, searchOptions.equipment.armour.enabled, searchOptions.equipment.armour.min, searchOptions.equipment.armour.max, () => toggleEquip("armour"), v => updateEquipVal("armour", "min", v), v => updateEquipVal("armour", "max", v))}
                {parsedItem.evasion !== null &&
                  renderCompactPropRow("Evasion", parsedItem.evasion, searchOptions.equipment.evasion.enabled, searchOptions.equipment.evasion.min, searchOptions.equipment.evasion.max, () => toggleEquip("evasion"), v => updateEquipVal("evasion", "min", v), v => updateEquipVal("evasion", "max", v))}
                {parsedItem.energyShield !== null &&
                  renderCompactPropRow("Energy Shield", parsedItem.energyShield, searchOptions.equipment.energyShield.enabled, searchOptions.equipment.energyShield.min, searchOptions.equipment.energyShield.max, () => toggleEquip("energyShield"), v => updateEquipVal("energyShield", "min", v), v => updateEquipVal("energyShield", "max", v))}
                {parsedItem.spiritBase !== null && game === "poe2" &&
                  renderCompactPropRow("Spirit", parsedItem.spiritBase, searchOptions.equipment.spirit.enabled, searchOptions.equipment.spirit.min, searchOptions.equipment.spirit.max, () => toggleEquip("spirit"), v => updateEquipVal("spirit", "min", v), v => updateEquipVal("spirit", "max", v))}
                {parsedItem.weaponDps &&
                  renderCompactPropRow("Total DPS", parsedItem.weaponDps.totalDps, searchOptions.equipment.dps.enabled, searchOptions.equipment.dps.min, searchOptions.equipment.dps.max, () => toggleEquip("dps"), v => updateEquipVal("dps", "min", v), v => updateEquipVal("dps", "max", v))}
              </Stack>

              {/* Mod Rows */}
              {primaryFilters.length > 0 && (
                <Stack spacing={0.25} sx={{ mt: 0.45, pt: 0.45, borderTop: `1px solid ${C.borderSoft}` }}>
                  {primaryFilters.map(renderCompactModRow)}
                </Stack>
              )}

              {/* Collapsible Hidden Mods */}
              {hiddenFilters.length > 0 && (
                <Box sx={{ mt: 0.3 }}>
                  <Box
                    onClick={() => setShowHiddenMods(prev => !prev)}
                    sx={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 0.25,
                      cursor: "pointer",
                      color: C.muted,
                      fontSize: 10.5,
                      "&:hover": { color: C.text },
                    }}
                  >
                    {showHiddenMods ? <ExpandLessIcon sx={{ fontSize: 14 }} /> : <ExpandMoreIcon sx={{ fontSize: 14 }} />}
                    <span>Show {hiddenFilters.length} Hidden Mod{hiddenFilters.length > 1 ? "s" : ""}</span>
                  </Box>
                  <Collapse in={showHiddenMods}>
                    <Stack spacing={0.25} sx={{ mt: 0.25 }}>
                      {hiddenFilters.map(renderCompactModRow)}
                    </Stack>
                  </Collapse>
                </Box>
              )}

              {/* Single Compact Action Strip: Rarity | Corrupt | Presets | Search */}
              <Stack
                direction="row"
                spacing={0.5}
                alignItems="center"
                justifyContent="space-between"
                sx={{ mt: 0.65, pt: 0.6, borderTop: `1px solid ${C.borderSoft}` }}
              >
                <Stack direction="row" spacing={0.45} alignItems="center">
                  <select
                    value={searchOptions.rarity}
                    onChange={e => updateToolbarOption("rarity", e.target.value)}
                    style={slimSelectStyle}
                  >
                    <option value="any">Rarity: Any</option>
                    <option value="unique">Unique</option>
                    <option value="rare">Rare</option>
                    <option value="magic">Magic</option>
                    <option value="normal">Normal</option>
                  </select>
                  <select
                    value={searchOptions.corrupted}
                    onChange={e => updateToolbarOption("corrupted", e.target.value)}
                    style={slimSelectStyle}
                  >
                    <option value="any">Any</option>
                    <option value="false">Modifiable</option>
                    <option value="true">Corrupted</option>
                  </select>
                </Stack>

                <Stack direction="row" spacing={0.35} alignItems="center">
                  {[
                    { id: "exact", label: "Exact" },
                    { id: "quick", label: "-10%" },
                    { id: "broad", label: "-20%" },
                  ].map(p => (
                    <Box
                      key={p.id}
                      onClick={() => applyRangePreset(p.id)}
                      sx={{
                        px: 0.65,
                        height: 22,
                        display: "flex",
                        alignItems: "center",
                        borderRadius: 0.5,
                        fontSize: 10.5,
                        cursor: "pointer",
                        userSelect: "none",
                        bgcolor: presetMode === p.id ? C.goldDim : "transparent",
                        color: presetMode === p.id ? C.gold : C.muted,
                        border: `1px solid ${presetMode === p.id ? C.gold : C.borderSoft}`,
                      }}
                    >
                      {p.label}
                    </Box>
                  ))}
                  <Box
                    onClick={() => triggerManualSearch()}
                    sx={{
                      px: 0.9,
                      height: 22,
                      display: "flex",
                      alignItems: "center",
                      gap: 0.35,
                      borderRadius: 0.5,
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                      bgcolor: C.gold,
                      color: "#111013",
                      "&:hover": { opacity: 0.9 },
                    }}
                  >
                    <SearchIcon sx={{ fontSize: 13 }} />
                    <span>Go</span>
                  </Box>
                </Stack>
              </Stack>
            </Box>
          )}

          {/* Centered Glanceable Price Strip + Results */}
          {loading ? (
            <Stack alignItems="center" justifyContent="center" spacing={0.8} sx={{ py: 4 }}>
              <CircularProgress size={22} sx={{ color: C.gold }} />
              <Typography sx={{ fontSize: 11, color: C.muted }}>
                Searching live {game.toUpperCase()} market...
              </Typography>
            </Stack>
          ) : result ? (
            <Stack spacing={0.75}>
              {/* Centered Estimated Value Strip (PoE Overlay II Style) */}
              <Box
                sx={{
                  bgcolor: C.panel,
                  border: `1px solid ${C.border}`,
                  borderRadius: 1,
                  px: 1.1,
                  py: 0.75,
                  textAlign: "center",
                }}
              >
                <Stack direction="row" justifyContent="center" alignItems="center" spacing={0.75}>
                  <Typography sx={{ fontSize: 11, color: C.muted }}>Est. Value</Typography>
                  <Typography sx={{ fontSize: 14, color: C.muted }}>≈</Typography>
                  <InlinePrice
                    amount={result.prediction.fair.amount}
                    currency={result.prediction.fair.currency}
                    currencyMap={currencyMap}
                    large
                  />
                </Stack>
                <Typography sx={{ fontSize: 10.5, color: C.muted, mt: 0.2 }}>
                  Range: <b style={{ color: C.text }}>{result.prediction.low.display}</b> – <b style={{ color: C.text }}>{result.prediction.high.display}</b>
                  {" · "}
                  <span style={{ color: result.prediction.confidence === "High" ? C.pseudoGreen : C.gold }}>
                    {result.prediction.confidence}
                  </span>
                  {" · "}
                  {result.total} listed
                  {result.rates?.divine
                    ? ` · 1 Div ≈ ${Math.round(result.rates.divine)} ${game === "poe2" ? "ex" : "c"}`
                    : ""}
                </Typography>

                {/* Collapsible Price Drivers & Histogram */}
                {hasBreakdown && (
                  <Box sx={{ mt: 0.35 }}>
                    <Box
                      onClick={() => setShowDetails(prev => !prev)}
                      sx={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: 0.2,
                        fontSize: 10,
                        color: C.gold,
                        cursor: "pointer",
                        opacity: 0.85,
                        "&:hover": { opacity: 1 },
                      }}
                    >
                      <span>{showDetails ? "Hide Breakdown" : "Price Drivers & Chart"}</span>
                      {showDetails ? <ExpandLessIcon sx={{ fontSize: 13 }} /> : <ExpandMoreIcon sx={{ fontSize: 13 }} />}
                    </Box>

                    <Collapse in={showDetails}>
                      <Box sx={{ mt: 0.6, pt: 0.6, borderTop: `1px solid ${C.borderSoft}` }}>
                        {result.prediction.histogram?.length > 1 && (
                          <Stack direction="row" spacing={0.5} alignItems="flex-end" sx={{ height: 32, mb: 0.6 }}>
                            {result.prediction.histogram.map((b, bi) => (
                              <Tooltip key={bi} title={`${b.count} listing(s) around ${b.label}`}>
                                <Box sx={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center" }}>
                                  <Box
                                    sx={{
                                      width: "100%",
                                      height: `${Math.max(6, Math.round((b.pct / 100) * 20))}px`,
                                      borderRadius: "2px 2px 0 0",
                                      bgcolor: b.isMedianBucket ? C.gold : "rgba(155, 148, 136, 0.3)",
                                    }}
                                  />
                                  <Typography sx={{ fontSize: 8.5, color: C.muted }} noWrap>
                                    {b.label}
                                  </Typography>
                                </Box>
                              </Tooltip>
                            ))}
                          </Stack>
                        )}
                        {result.prediction.drivers?.length > 0 && (
                          <Stack direction="row" spacing={0.45} justifyContent="center" flexWrap="wrap" useFlexGap>
                            {result.prediction.drivers.map((d, di) => (
                              <Tooltip key={di} title={d.detail || ""}>
                                <Stack
                                  direction="row"
                                  spacing={0.25}
                                  alignItems="center"
                                  sx={{
                                    px: 0.6,
                                    py: 0.15,
                                    borderRadius: 0.5,
                                    fontSize: 10,
                                    color: d.impact === "up" ? C.pseudoGreen : C.gold,
                                    bgcolor: d.impact === "up" ? C.pseudoBg : C.goldDim,
                                  }}
                                >
                                  {d.impact === "up" ? <TrendingUpIcon sx={{ fontSize: 11 }} /> : <TrendingDownIcon sx={{ fontSize: 11 }} />}
                                  <span>{d.label}</span>
                                </Stack>
                              </Tooltip>
                            ))}
                          </Stack>
                        )}
                      </Box>
                    </Collapse>
                  </Box>
                )}
              </Box>

              {/* Slim 1-Line Results Toolbar */}
              <Stack direction="row" spacing={0.45} alignItems="center">
                <select
                  value={searchOptions.currency}
                  onChange={e => updateToolbarOption("currency", e.target.value)}
                  style={{ ...slimSelectStyle, flex: 1 }}
                >
                  <option value="any">Any Currency</option>
                  <option value="exalted">Exalted Orb</option>
                  <option value="chaos">Chaos Orb</option>
                  <option value="divine">Divine Orb</option>
                </select>
                <select
                  value={searchOptions.status}
                  onChange={e => updateToolbarOption("status", e.target.value)}
                  style={{ ...slimSelectStyle, flex: 1 }}
                >
                  {game === "poe2" && <option value="securable">Instant Buyout</option>}
                  <option value="online">Online Only</option>
                  <option value="any">Any Status</option>
                </select>
                <select
                  value={searchOptions.indexed}
                  onChange={e => updateToolbarOption("indexed", e.target.value)}
                  style={{ ...slimSelectStyle, flex: 0.85 }}
                >
                  <option value="any">Any Time</option>
                  <option value="1hour">1 Hour</option>
                  <option value="3hours">3 Hours</option>
                  <option value="12hours">12 Hours</option>
                  <option value="1day">1 Day</option>
                  <option value="3days">3 Days</option>
                  <option value="1week">1 Week</option>
                </select>

                <Tooltip title="Refresh">
                  <IconButton size="small" onClick={() => triggerManualSearch()} sx={{ p: 0.35, color: C.muted, border: `1px solid ${C.borderSoft}`, borderRadius: 0.5 }}>
                    <RefreshIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </Tooltip>
                {result.tradeUrl && (
                  <>
                    <Tooltip title="Track Live in POE Kit">
                      <IconButton size="small" onClick={handleTrackLive} sx={{ p: 0.35, color: C.gold, border: `1px solid ${C.borderSoft}`, borderRadius: 0.5 }}>
                        <BoltIcon sx={{ fontSize: 14 }} />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Open in Chrome">
                      <IconButton size="small" onClick={() => window.poeApi.openExternal(result.tradeUrl)} sx={{ p: 0.35, color: C.muted, border: `1px solid ${C.borderSoft}`, borderRadius: 0.5 }}>
                        <OpenInNewIcon sx={{ fontSize: 13 }} />
                      </IconButton>
                    </Tooltip>
                  </>
                )}
              </Stack>

              {/* Crisp Zebra-Striped Listings Table */}
              <Box sx={{ bgcolor: C.panel, border: `1px solid ${C.borderSoft}`, borderRadius: 1, overflow: "hidden" }}>
                <Stack
                  direction="row"
                  alignItems="center"
                  sx={{ px: 0.75, py: 0.4, bgcolor: "#0f0e12", borderBottom: `1px solid ${C.borderSoft}` }}
                >
                  <Box sx={{ width: 22 }} />
                  <Typography sx={{ width: 92, fontSize: 10, color: C.muted, fontWeight: 700 }}>Price</Typography>
                  <Typography sx={{ width: 32, fontSize: 10, color: C.muted, fontWeight: 700 }}>iLvl</Typography>
                  <Typography sx={{ flexGrow: 1, fontSize: 10, color: C.muted, fontWeight: 700 }}>Account</Typography>
                  <Typography sx={{ width: 42, fontSize: 10, color: C.muted, fontWeight: 700, textAlign: "right" }}>Listed</Typography>
                  <Box sx={{ width: 44 }} />
                </Stack>

                {result.prediction.comparables.length === 0 ? (
                  <Typography sx={{ p: 1.25, fontSize: 11, color: C.muted, textAlign: "center" }}>
                    No listings match. Try -20% or Any Currency.
                  </Typography>
                ) : (
                  result.prediction.comparables.map((comp, idx) => {
                    const isExpanded = expandedRow === idx;
                    return (
                      <Box
                        key={comp.itemHash || idx}
                        sx={{
                          bgcolor: isExpanded
                            ? "rgba(200, 170, 110, 0.08)"
                            : idx % 2 === 1
                              ? C.zebra
                              : "transparent",
                          borderBottom: `1px solid rgba(255,255,255,0.035)`,
                          "&:last-child": { borderBottom: "none" },
                        }}
                      >
                        <Stack
                          direction="row"
                          alignItems="center"
                          sx={{
                            height: 26,
                            px: 0.75,
                            "&:hover": { bgcolor: C.rowHover },
                          }}
                        >
                          <Box sx={{ width: 22 }}>
                            <IconButton
                              size="small"
                              onClick={() => setExpandedRow(isExpanded ? null : idx)}
                              sx={{ p: 0.2, color: isExpanded ? C.gold : C.muted }}
                            >
                              <VisibilityIcon sx={{ fontSize: 13 }} />
                            </IconButton>
                          </Box>

                          <Box sx={{ width: 92 }}>
                            <InlinePrice
                              amount={comp.priceAmount}
                              currency={comp.priceCurrency}
                              currencyMap={currencyMap}
                            />
                          </Box>

                          <Typography sx={{ width: 32, fontSize: 11, color: C.text }}>
                            {comp.ilvl ?? "—"}
                          </Typography>

                          <Typography sx={{ flexGrow: 1, fontSize: 11, color: C.muted }} noWrap>
                            {comp.seller || "Unknown"}
                          </Typography>

                          <Typography sx={{ width: 42, fontSize: 10.5, color: C.muted, textAlign: "right" }}>
                            {formatAge(comp.indexed)}
                          </Typography>

                          <Box sx={{ width: 44, display: "flex", justifyContent: "flex-end", gap: 0.2 }}>
                            {comp.hideoutToken && (
                              <Tooltip title="Travel to seller hideout">
                                <IconButton size="small" onClick={() => handleTravelHideout(comp)} sx={{ p: 0.25, color: C.gold }}>
                                  <HomeIcon sx={{ fontSize: 13.5 }} />
                                </IconButton>
                              </Tooltip>
                            )}
                            {comp.whisperMessage && (
                              <Tooltip title="Copy whisper">
                                <IconButton size="small" onClick={() => handleCopyWhisper(comp)} sx={{ p: 0.25, color: C.muted }}>
                                  <ContentCopyIcon sx={{ fontSize: 12.5 }} />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Box>
                        </Stack>

                        <Collapse in={isExpanded}>
                          <Box sx={{ px: 1.25, py: 0.65, bgcolor: "#0d0c0f", borderTop: `1px solid ${C.borderSoft}` }}>
                            <Typography sx={{ fontSize: 11, fontWeight: 700, color: getRarityColor(comp.frameType) }}>
                              {comp.itemTitle}
                            </Typography>
                            {(comp.diff.better.length > 0 || comp.diff.worse.length > 0) && (
                              <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap sx={{ my: 0.35 }}>
                                {comp.diff.better.map((b, bi) => (
                                  <Typography key={`b-${bi}`} sx={{ fontSize: 9.5, color: C.pseudoGreen, px: 0.5, bgcolor: C.pseudoBg, borderRadius: 0.4 }}>
                                    Yours: {b}
                                  </Typography>
                                ))}
                                {comp.diff.worse.map((w, wi) => (
                                  <Typography key={`w-${wi}`} sx={{ fontSize: 9.5, color: C.gold, px: 0.5, bgcolor: C.goldDim, borderRadius: 0.4 }}>
                                    {w}
                                  </Typography>
                                ))}
                              </Stack>
                            )}
                            {(comp.mods || []).slice(0, 7).map((m, mi) => (
                              <Typography key={mi} sx={{ fontSize: 10.5, color: C.modBlue, lineHeight: 1.35 }}>
                                {m}
                              </Typography>
                            ))}
                          </Box>
                        </Collapse>
                      </Box>
                    );
                  })
                )}
              </Box>
            </Stack>
          ) : null}
        </Box>
      </Box>
    </ThemeProvider>
  );
}
