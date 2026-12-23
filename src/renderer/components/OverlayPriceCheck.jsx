import React, { useEffect, useMemo, useRef, useState } from "react";
import { computeRollPct } from "../../shared/itemTextParser.js";
import { formatCopyPriceString, formatPriceInCurrency } from "../../shared/pricePredictor.js";
import { getItemLocalDefenseTypes, getItemTopDps } from "../../shared/statMatcher.js";
import { getRarityColor } from "../theme.js";
import "./overlay.css";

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
  if (diffSec < 60) return `${diffSec}s`;
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h`;
  return `${Math.floor(diffSec / 86400)}d`;
};

const tierClass = tier => {
  if (!tier) return "";
  const t = String(tier).toUpperCase();
  if (t.startsWith("P")) return "p";
  if (t.startsWith("S")) return "s";
  if (t === "IMP" || t === "FRAC") return "imp";
  if (t === "ENC" || t === "DESC") return "enc";
  if (t === "RUNE" || t === "BOND") return "rune";
  return "other";
};

const getCompKey = (comp, idx) => comp?.itemHash || String(idx);

const getAffixBadgeMeta = mod => {
  const affix = String(mod?.affix || "").toLowerCase();
  const rawTier = typeof mod?.tier === "string" ? mod.tier.trim() : "";
  if (affix === "prefix" || rawTier.toUpperCase().startsWith("P")) {
    return { label: rawTier || "P", cls: "p" };
  }
  if (affix === "suffix" || rawTier.toUpperCase().startsWith("S")) {
    return { label: rawTier || "S", cls: "s" };
  }
  if (affix === "implicit") return { label: rawTier || "IMP", cls: "imp" };
  if (affix === "enchant") return { label: rawTier || "ENC", cls: "enc" };
  if (affix === "rune") return { label: rawTier || "RUNE", cls: "rune" };
  if (affix === "bonded") return { label: rawTier || "BOND", cls: "rune" };
  if (affix === "fractured") return { label: rawTier || "FRAC", cls: "imp" };
  if (affix === "desecrated") return { label: rawTier || "DESC", cls: "enc" };
  if (affix === "crafted") return { label: rawTier || "CRAFT", cls: "other" };
  if (rawTier) return { label: rawTier, cls: tierClass(rawTier) };
  return null;
};

const getListingDetailedMods = comp => {
  if (Array.isArray(comp?.detailedMods) && comp.detailedMods.length > 0) {
    return comp.detailedMods;
  }
  const structured = [
    ...(comp?.enchantMods || []).map(text => ({ text, affix: "enchant", tier: "ENC" })),
    ...(comp?.runeMods || []).map(text => ({ text, affix: "rune", tier: "RUNE" })),
    ...(comp?.implicitMods || []).map(text => ({ text, affix: "implicit", tier: "IMP" })),
    ...(comp?.fracturedMods || []).map(text => ({ text, affix: "fractured", tier: "FRAC" })),
    ...(comp?.desecratedMods || []).map(text => ({ text, affix: "desecrated", tier: "DESC" })),
    ...(comp?.explicitModsDetailed || []).map(m => {
      const t = String(m?.tier || "").toUpperCase();
      const affix = t.startsWith("P") ? "prefix" : t.startsWith("S") ? "suffix" : "explicit";
      return { text: m.text, affix, tier: m.tier || null };
    }),
    ...(comp?.craftedMods || []).map(text => ({ text, affix: "crafted", tier: "CRAFT" })),
  ];
  if (structured.length > 0) return structured;
  return (comp?.mods || []).map(text => ({ text, affix: "explicit", tier: null }));
};

const PRESET_FACTORS = {
  exact: 1,
  tight: 0.95,
  quick: 0.9,
  broad: 0.8,
};

const scaleMinVal = (val, factor) =>
  Number.isFinite(val) && val > 0 ? Math.max(1, Math.floor(val * factor)) : "";

const parseRateLimitSeconds = err => {
  const msg = String(err?.message || err || "");
  if (!/429|rate.?limit|too many requests/i.test(msg)) return null;
  const match =
    msg.match(/retry[- ]after[:\s]+(\d+)/i) ||
    msg.match(/(\d+)\s*(?:s|sec|second)/i);
  const secs = match ? Number(match[1]) : 10;
  return Number.isFinite(secs) && secs > 0 ? secs : 10;
};

const resolveDisplayedPrice = (entry, targetCurrency, game, rates) => {
  if (!entry) return null;
  if (!targetCurrency || targetCurrency === "auto") return entry;
  let baseAmt = Number(entry.baseAmount);
  if (!Number.isFinite(baseAmt)) {
    const amt = Number(entry.amount);
    if (!Number.isFinite(amt)) return entry;
    const curKey = String(entry.currency || "").toLowerCase();
    const rate = rates?.[curKey];
    baseAmt = Number.isFinite(rate) && rate > 0 ? amt * rate : amt;
  }
  return formatPriceInCurrency(baseAmt, targetCurrency, game, rates);
};

const buildDefaultSearchOptions = (item, targetGame, matchedStats = [], factor = 0.9) => {
  const isUnique = item?.rarity === "Unique";
  const localDefTypes = getItemLocalDefenseTypes(item, matchedStats);
  const topDps = getItemTopDps(item);

  return {
    status: targetGame === "poe2" ? "securable" : "online",
    currency: "any",
    indexed: "any",
    rarity:
      item?.rarity &&
      !item?.isExpeditionCurrency &&
      ["Unique", "Rare", "Magic", "Normal"].includes(item.rarity)
        ? item.rarity.toLowerCase()
        : "any",
    corrupted: item?.corrupted ? "true" : "any",
    forceBaseType: false,
    exactModTypes: true,
    ilvl: { enabled: false, min: item?.ilvl ?? "", max: "" },
    reqLevel: { enabled: false, min: "", max: item?.reqLevel ?? "" },
    equipment: {
      armour: {
        enabled: !isUnique && Number(item?.armour) > 0 && localDefTypes.has("armour"),
        min: scaleMinVal(item?.armour, factor),
        max: "",
      },
      evasion: {
        enabled: !isUnique && Number(item?.evasion) > 0 && localDefTypes.has("evasion"),
        min: scaleMinVal(item?.evasion, factor),
        max: "",
      },
      energyShield: {
        enabled:
          !isUnique &&
          Number(item?.energyShield) > 0 &&
          localDefTypes.has("energyShield"),
        min: scaleMinVal(item?.energyShield, factor),
        max: "",
      },
      spirit: { enabled: false, min: item?.spiritBase ?? "", max: "" },
      dps: {
        enabled: !isUnique && topDps > 0,
        min: scaleMinVal(topDps, factor),
        max: "",
      },
    },
    manualSearch: false,
  };
};

// Lightweight inline SVG icons (zero icon-font/MUI overhead)
const Icon = ({ path, size = 13 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {path}
  </svg>
);

const ICONS = {
  close: <><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></>,
  search: <><circle cx="11" cy="11" r="7" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></>,
  refresh: <><polyline points="23 4 23 10 17 10" /><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" /></>,
  bolt: <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />,
  ext: <><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" /><polyline points="15 3 21 3 21 9" /><line x1="10" y1="14" x2="21" y2="3" /></>,
  eye: <><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx="12" cy="12" r="3" /></>,
  home: <><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" /></>,
  copy: <><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  chevDown: <polyline points="6 9 12 15 18 9" />,
  chevUp: <polyline points="18 15 12 9 6 15" />,
};

const InlinePrice = ({ amount, currency, currencyMap, large = false }) => {
  const key = String(currency || "").toLowerCase();
  const meta = currencyMap?.[key];
  const label = meta?.text || currency || "";
  return (
    <span className={`pk-inline-price${large ? " large" : ""}${key === "divine" ? " divine" : ""}`}>
      <strong>{amount}×</strong>
      {meta?.image ? (
        <img src={meta.image} alt={label} title={label} />
      ) : (
        <span style={{ fontSize: large ? 12 : 10, color: "#d4b473", fontWeight: 600 }}>{label}</span>
      )}
    </span>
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
  const [inspectedKeys, setInspectedKeys] = useState([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusNote, setStatusNote] = useState("");
  const [displayCurrency, setDisplayCurrency] = useState("auto");
  const [copiedPrice, setCopiedPrice] = useState(false);
  const [rateLimitSeconds, setRateLimitSeconds] = useState(0);

  const leaguesRef = useRef(leagues);
  leaguesRef.current = leagues;
  const gameRef = useRef(game);
  gameRef.current = game;
  const inspectedKeysRef = useRef(inspectedKeys);
  inspectedKeysRef.current = inspectedKeys;
  const leaguesReadyRef = useRef(null);
  const copyTimerRef = useRef(null);

  useEffect(() => {
    if (rateLimitSeconds <= 0) return undefined;
    const id = setInterval(() => {
      setRateLimitSeconds(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [rateLimitSeconds > 0]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = e => {
      if (e.key === "Escape") {
        if (inspectedKeysRef.current.length > 0) {
          setInspectedKeys([]);
        } else {
          window.poeApi.hideOverlay();
        }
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
    setRateLimitSeconds(0);
    setStatusNote("");
    setInspectedKeys([]);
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
      const retrySecs = parseRateLimitSeconds(err);
      if (retrySecs !== null) {
        setRateLimitSeconds(retrySecs);
        setErrorMsg("");
      } else {
        setRateLimitSeconds(0);
        setErrorMsg(err.message || String(err));
      }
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
      setRateLimitSeconds(0);
      setStatusNote("");
      setDisplayCurrency("auto");
      setCopiedPrice(false);
      setShowHiddenMods(false);
      setShowDetails(false);
      setInspectedKeys([]);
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
        const initialOpts = buildDefaultSearchOptions(
          prep.parsedItem,
          resolvedGame,
          prep.matchedStats || [],
          PRESET_FACTORS.quick
        );
        const initialFilters = (prep.matchedStats || []).map(m => ({
          ...m,
          isHidden:
            !m.enabled &&
            !m.isLocalDefense &&
            !m.isLocalWeaponDamage &&
            (m.weight || 0) < 65,
          min:
            Number.isFinite(m.value) && m.value > 0
              ? Math.max(1, Math.floor(m.value * PRESET_FACTORS.quick))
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
    const factor = PRESET_FACTORS[mode] ?? PRESET_FACTORS.quick;
    const updated = filters.map(f => ({
      ...f,
      min:
        Number.isFinite(f.value) && f.value > 0
          ? Math.max(1, Math.floor(f.value * factor))
          : f.min,
      max: "",
    }));
    const topDps = getItemTopDps(parsedItem);
    const nextEquipment = {
      ...searchOptions.equipment,
      armour:
        Number(parsedItem?.armour) > 0
          ? {
              ...searchOptions.equipment.armour,
              min: scaleMinVal(parsedItem.armour, factor),
              max: "",
            }
          : searchOptions.equipment.armour,
      evasion:
        Number(parsedItem?.evasion) > 0
          ? {
              ...searchOptions.equipment.evasion,
              min: scaleMinVal(parsedItem.evasion, factor),
              max: "",
            }
          : searchOptions.equipment.evasion,
      energyShield:
        Number(parsedItem?.energyShield) > 0
          ? {
              ...searchOptions.equipment.energyShield,
              min: scaleMinVal(parsedItem.energyShield, factor),
              max: "",
            }
          : searchOptions.equipment.energyShield,
      dps:
        topDps > 0
          ? {
              ...searchOptions.equipment.dps,
              min: scaleMinVal(topDps, factor),
              max: "",
            }
          : searchOptions.equipment.dps,
    };
    const nextOpts = { ...searchOptions, forceBaseType: false, equipment: nextEquipment };
    setFilters(updated);
    triggerManualSearch(updated, nextOpts);
  };

  const applyCraftingBasePreset = () => {
    setPresetMode("base");
    const updated = filters.map(f => ({
      ...f,
      enabled: f.modType === "implicit" || f.modType === "fractured",
    }));
    const nextEquipment = Object.fromEntries(
      Object.entries(searchOptions.equipment).map(([k, v]) => [
        k,
        { ...v, enabled: false },
      ])
    );
    const nextOpts = {
      ...searchOptions,
      forceBaseType: true,
      ilvl: {
        ...searchOptions.ilvl,
        enabled: parsedItem?.ilvl !== null && parsedItem?.ilvl !== undefined,
        min: parsedItem?.ilvl ?? searchOptions.ilvl.min,
      },
      equipment: nextEquipment,
    };
    setFilters(updated);
    triggerManualSearch(updated, nextOpts);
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
        .filter(f => !f.isHidden),
    [filters]
  );

  const hiddenFilters = useMemo(
    () =>
      filters
        .map((f, idx) => ({ ...f, _idx: idx }))
        .filter(f => f.isHidden),
    [filters]
  );

  const hasSpecialModTypes = useMemo(
    () =>
      filters.some(
        f =>
          f.modType === "fractured" ||
          f.modType === "desecrated" ||
          f.modType === "crafted"
      ),
    [filters]
  );

  const shownFair = useMemo(
    () =>
      resolveDisplayedPrice(
        result?.prediction?.fair,
        displayCurrency,
        game,
        result?.rates
      ),
    [result, displayCurrency, game]
  );
  const shownLow = useMemo(
    () =>
      resolveDisplayedPrice(
        result?.prediction?.low,
        displayCurrency,
        game,
        result?.rates
      ),
    [result, displayCurrency, game]
  );
  const shownHigh = useMemo(
    () =>
      resolveDisplayedPrice(
        result?.prediction?.high,
        displayCurrency,
        game,
        result?.rates
      ),
    [result, displayCurrency, game]
  );

  const handleCopyEstPrice = async () => {
    if (!shownFair) return;
    const copyText = formatCopyPriceString(shownFair.amount, shownFair.currency);
    if (!copyText) return;
    if (typeof window.poeApi?.copyToClipboard === "function") {
      await window.poeApi.copyToClipboard(copyText);
    }
    setCopiedPrice(true);
    if (copyTimerRef.current) clearTimeout(copyTimerRef.current);
    copyTimerRef.current = setTimeout(() => setCopiedPrice(false), 1400);
  };

  const rarityColor = getRarityColor(RARITY_TO_FRAME[parsedItem?.rarity] ?? 2);
  const currencyMap = currencyMaps[game] || {};
  const isUnmodifiable = Boolean(
    parsedItem?.corrupted ||
      parsedItem?.mirrored ||
      parsedItem?.unmodifiable ||
      parsedItem?.sanctified
  );

  const renderPropRow = (label, valText, enabled, minVal, maxVal, onToggle, onMin, onMax) => (
    <div key={label} className="pk-filter-row">
      <button type="button" onClick={onToggle} className={`pk-mod-btn prop${enabled ? " on" : ""}`}>
        <span>{label}</span>
        <strong style={{ color: enabled ? "#e7ca88" : "#e7e2d8" }}>{valText}</strong>
      </button>
      <input
        type="number"
        placeholder="min"
        value={minVal}
        onChange={e => onMin(e.target.value)}
        onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
        className="pk-num"
      />
      <input
        type="number"
        placeholder="max"
        value={maxVal}
        onChange={e => onMax(e.target.value)}
        onKeyDown={e => e.key === "Enter" && triggerManualSearch()}
        className="pk-num"
      />
    </div>
  );

  const renderModRow = f => {
    const rollRange = f.rollRange || f.range || parsedItem?.modRollRanges?.[f.text] || null;
    const rollPct = Number.isFinite(f.rollPct)
      ? f.rollPct
      : Number.isFinite(parsedItem?.modRollPcts?.[f.text])
        ? parsedItem.modRollPcts[f.text]
        : rollRange && Number.isFinite(f.value)
          ? computeRollPct(f.value, rollRange)
          : null;
    const rollPctClass =
      rollPct === null ? "" : rollPct >= 80 ? "high" : rollPct >= 40 ? "mid" : "low";
    const titleParts = [f.text];
    if (rollRange) titleParts.push(rollRange);
    if (rollPct !== null) titleParts.push(`(${rollPct}% roll)`);
    if (f.includedIn) titleParts.push(`— ${f.includedIn}`);
    return (
    <div key={f.statId || `${f.text}-${f._idx}`} className="pk-filter-row">
      <button
        type="button"
        onClick={() =>
          setFilters(prev =>
            prev.map((x, i) => (i === f._idx ? { ...x, enabled: !x.enabled } : x))
          )
        }
        className={`pk-mod-btn${f.isPseudo ? " pseudo" : ""}${f.enabled ? " on" : ""}`}
        title={titleParts.join(" ")}
      >
        {f.tier && <span className={`pk-tier ${tierClass(f.tier)}`}>{f.tier}</span>}
        {rollRange && <span className="pk-roll-range">{rollRange}</span>}
        {rollPct !== null && (
          <span className={`pk-roll-pct ${rollPctClass}`}>{rollPct}%</span>
        )}
        <span className="pk-mod-text">{f.text}</span>
        {f.includedIn && (
          <span className="pk-included-hint" title={f.includedIn}>
            {f.includedIn}
          </span>
        )}
      </button>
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
        className="pk-num"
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
        className="pk-num"
      />
    </div>
    );
  };

  const hasBreakdown =
    result &&
    ((result.prediction.histogram?.length || 0) > 1 ||
      (result.prediction.drivers?.length || 0) > 0);

  const inspectedListings = useMemo(() => {
    const comps = result?.prediction?.comparables || [];
    return inspectedKeys
      .map(key => {
        const idx = comps.findIndex((c, i) => getCompKey(c, i) === key);
        return idx >= 0 ? { key, comp: comps[idx] } : null;
      })
      .filter(Boolean);
  }, [inspectedKeys, result]);

  useEffect(() => {
    if (typeof window.poeApi?.setOverlayCompareCount === "function") {
      window.poeApi.setOverlayCompareCount(inspectedListings.length);
    }
  }, [inspectedListings.length]);

  const toggleInspectListing = key => {
    setInspectedKeys(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  return (
    <div className={`pk-overlay-layout${inspectedListings.length > 0 ? " has-compare" : ""}`}>
      <div className={`pk-shell ${game}`}>
      {/* Draggable Title Bar */}
      <div className="pk-topbar">
        <div className="pk-topbar-left">
          <span className="pk-dot" />
          <span className="pk-brand">POE KIT</span>
          <span className="pk-meta">
            {game === "poe2" ? "PoE 2" : "PoE 1"} · {leagues[game] || "Standard"}
          </span>
        </div>
        <div className="pk-topbar-right">
          <span className="pk-kbd">ESC</span>
          <button
            type="button"
            className="pk-icon-btn"
            onClick={() => window.poeApi.hideOverlay()}
            title="Close"
          >
            <Icon path={ICONS.close} size={13} />
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="pk-body">
        {parsedItem && (
          <div className="pk-item-header">
            <div className="pk-item-title" style={{ color: rarityColor }}>
              {parsedItem.itemTitle}
            </div>
            <div className="pk-badges">
              {parsedItem.baseTypeResolved && parsedItem.resolvedBaseType && (
                <span className="pk-badge gold">{parsedItem.resolvedBaseType}</span>
              )}
              {parsedItem.stackSize > 1 && (
                <span className="pk-badge gold">Stack ×{parsedItem.stackSize}</span>
              )}
              {parsedItem.areaLevel !== null && parsedItem.areaLevel !== undefined && (
                <span className="pk-badge blue">Area Lv {parsedItem.areaLevel}</span>
              )}
              {(parsedItem.expeditionFactions || []).map(f => (
                <span key={f} className="pk-badge gold">{f}</span>
              ))}
              {parsedItem.weaponDps && (
                <span className="pk-badge blue">
                  {parsedItem.weaponDps.totalDps} DPS
                  {parsedItem.weaponDps.pDps > 0 ? ` (${parsedItem.weaponDps.pDps}p)` : ""}
                </span>
              )}
              {!isUnmodifiable && parsedItem.emptyPrefixes > 0 && (
                <span className="pk-badge green">{parsedItem.emptyPrefixes} Open P</span>
              )}
              {!isUnmodifiable && parsedItem.emptySuffixes > 0 && (
                <span className="pk-badge green">{parsedItem.emptySuffixes} Open S</span>
              )}
              {(parsedItem.expeditionWarnings || []).map(w => (
                <span key={`exp-${w}`} className="pk-badge expedition">☠ {w}</span>
              ))}
              {(parsedItem.dangerousMods || [])
                .filter(w => !(parsedItem.expeditionWarnings || []).includes(w))
                .map(w => (
                  <span key={w} className="pk-badge danger">⚠ {w}</span>
                ))}
            </div>
          </div>
        )}

        {rateLimitSeconds > 0 && (
          <div className="pk-rate-limit" role="status">
            Rate limited — retry in {rateLimitSeconds}s
          </div>
        )}
        {errorMsg && <div className="pk-error">{errorMsg}</div>}
        {statusNote && <div className="pk-note">{statusNote}</div>}

        {/* Filter Card */}
        {parsedItem && (
          <div className="pk-card">
            <div className="pk-filter-list">
              {parsedItem.ilvl !== null &&
                renderPropRow("Item Level", parsedItem.ilvl, searchOptions.ilvl.enabled, searchOptions.ilvl.min, searchOptions.ilvl.max, () => toggleProp("ilvl"), v => updatePropVal("ilvl", "min", v), v => updatePropVal("ilvl", "max", v))}
              {parsedItem.reqLevel !== null &&
                renderPropRow("Req Level", parsedItem.reqLevel, searchOptions.reqLevel.enabled, searchOptions.reqLevel.min, searchOptions.reqLevel.max, () => toggleProp("reqLevel"), v => updatePropVal("reqLevel", "min", v), v => updatePropVal("reqLevel", "max", v))}
              {parsedItem.armour !== null &&
                renderPropRow("Armour", parsedItem.armour, searchOptions.equipment.armour.enabled, searchOptions.equipment.armour.min, searchOptions.equipment.armour.max, () => toggleEquip("armour"), v => updateEquipVal("armour", "min", v), v => updateEquipVal("armour", "max", v))}
              {parsedItem.evasion !== null &&
                renderPropRow("Evasion", parsedItem.evasion, searchOptions.equipment.evasion.enabled, searchOptions.equipment.evasion.min, searchOptions.equipment.evasion.max, () => toggleEquip("evasion"), v => updateEquipVal("evasion", "min", v), v => updateEquipVal("evasion", "max", v))}
              {parsedItem.energyShield !== null &&
                renderPropRow("Energy Shield", parsedItem.energyShield, searchOptions.equipment.energyShield.enabled, searchOptions.equipment.energyShield.min, searchOptions.equipment.energyShield.max, () => toggleEquip("energyShield"), v => updateEquipVal("energyShield", "min", v), v => updateEquipVal("energyShield", "max", v))}
              {parsedItem.spiritBase !== null && game === "poe2" &&
                renderPropRow("Spirit", parsedItem.spiritBase, searchOptions.equipment.spirit.enabled, searchOptions.equipment.spirit.min, searchOptions.equipment.spirit.max, () => toggleEquip("spirit"), v => updateEquipVal("spirit", "min", v), v => updateEquipVal("spirit", "max", v))}
              {getItemTopDps(parsedItem) > 0 &&
                renderPropRow("Total DPS", getItemTopDps(parsedItem), searchOptions.equipment.dps.enabled, searchOptions.equipment.dps.min, searchOptions.equipment.dps.max, () => toggleEquip("dps"), v => updateEquipVal("dps", "min", v), v => updateEquipVal("dps", "max", v))}
            </div>

            {primaryFilters.length > 0 && (
              <>
                <div className="pk-divider-soft" />
                <div className="pk-filter-list">{primaryFilters.map(renderModRow)}</div>
              </>
            )}

            {(hiddenFilters.length > 0 || hasSpecialModTypes) && (
              <div className="pk-mod-footer">
                {hiddenFilters.length > 0 ? (
                  <button
                    type="button"
                    className="pk-link-toggle"
                    onClick={() => setShowHiddenMods(prev => !prev)}
                  >
                    <Icon path={showHiddenMods ? ICONS.chevUp : ICONS.chevDown} size={12} />
                    <span>Show {hiddenFilters.length} Hidden Mod{hiddenFilters.length > 1 ? "s" : ""}</span>
                  </button>
                ) : (
                  <span />
                )}
                {hasSpecialModTypes && (
                  <button
                    type="button"
                    className={`pk-mod-type-toggle${searchOptions.exactModTypes !== false ? " exact" : ""}`}
                    onClick={() =>
                      updateToolbarOption("exactModTypes", searchOptions.exactModTypes === false)
                    }
                    title="Switch whether Fractured, Desecrated, and Crafted mods match their exact stat group or generic Explicit"
                  >
                    {searchOptions.exactModTypes !== false ? "Exact Mod Types" : "Match as Explicit"}
                  </button>
                )}
              </div>
            )}
            {hiddenFilters.length > 0 && showHiddenMods && (
              <div className="pk-filter-list" style={{ marginTop: 3 }}>
                {hiddenFilters.map(renderModRow)}
              </div>
            )}

            <div className="pk-action-strip">
              <div className="pk-group">
                <select
                  value={searchOptions.rarity}
                  onChange={e => updateToolbarOption("rarity", e.target.value)}
                  className="pk-select"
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
                  className="pk-select"
                >
                  <option value="any">Any</option>
                  <option value="false">Modifiable</option>
                  <option value="true">Corrupted</option>
                </select>
              </div>

              <div className="pk-group">
                {[
                  { id: "exact", label: "Exact" },
                  { id: "tight", label: "-5%" },
                  { id: "quick", label: "-10%" },
                  { id: "broad", label: "-20%" },
                ].map(p => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => applyRangePreset(p.id)}
                    className={`pk-preset${presetMode === p.id ? " active" : ""}`}
                  >
                    {p.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={applyCraftingBasePreset}
                  className={`pk-preset${presetMode === "base" ? " active" : ""}`}
                  title="Crafting Base: Item Level + Base Type + Implicits/Fractured"
                >
                  Base
                </button>
                <button
                  type="button"
                  onClick={() => triggerManualSearch()}
                  className="pk-btn-search"
                >
                  <Icon path={ICONS.search} size={12} />
                  <span>Go</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Loading / Results */}
        {loading ? (
          <div className="pk-loading">
            <div className="pk-spinner" />
            <span>Searching live {game.toUpperCase()} market...</span>
          </div>
        ) : result ? (
          <>
            {/* Hero Estimated Value Card */}
            <div className="pk-card hero">
              <div className="pk-price-row">
                <span className="pk-price-label">Est. Value</span>
                <span className="pk-price-label">≈</span>
                <button
                  type="button"
                  className="pk-copy-price-btn"
                  onClick={handleCopyEstPrice}
                  title="Click to copy ~b/o price"
                >
                  <InlinePrice
                    amount={shownFair?.amount ?? result.prediction.fair.amount}
                    currency={shownFair?.currency ?? result.prediction.fair.currency}
                    currencyMap={currencyMap}
                    large
                  />
                  {copiedPrice && <span className="pk-copied-pill">Copied!</span>}
                </button>
                <select
                  aria-label="Display currency"
                  value={displayCurrency}
                  onChange={e => setDisplayCurrency(e.target.value)}
                  className="pk-select pk-curr-select"
                >
                  <option value="auto">Auto</option>
                  <option value="exalted">Exalted</option>
                  <option value="chaos">Chaos</option>
                  <option value="divine">Divine</option>
                </select>
              </div>
              <div className="pk-price-sub">
                Range: <b>{shownLow?.display ?? result.prediction.low.display}</b> – <b>{shownHigh?.display ?? result.prediction.high.display}</b>
                {" · "}
                <span style={{ color: result.prediction.confidence === "High" ? "#79d498" : "#e2c27e" }}>
                  {result.prediction.confidence}
                </span>
                {" · "}
                {result.currencyRateNote ? result.currencyRateNote : `${result.total} listed`}
                {result.stackTotal && result.stackSize > 1
                  ? ` · Stack (×${result.stackSize}): ${result.stackTotal.display}`
                  : ""}
                {result.rates?.divine
                  ? ` · 1 Div ≈ ${Math.round(result.rates.divine)} ${game === "poe2" ? "ex" : "c"}`
                  : ""}
              </div>

              {hasBreakdown && (
                <div style={{ textAlign: "center", marginTop: 4 }}>
                  <button
                    type="button"
                    className="pk-link-toggle gold"
                    onClick={() => setShowDetails(prev => !prev)}
                  >
                    <span>{showDetails ? "Hide Breakdown" : "Price Drivers & Chart"}</span>
                    <Icon path={showDetails ? ICONS.chevUp : ICONS.chevDown} size={11} />
                  </button>

                  {showDetails && (
                    <>
                      {result.prediction.histogram?.length > 1 && (
                        <div className="pk-histogram">
                          {result.prediction.histogram.map((b, bi) => (
                            <div key={bi} className="pk-bar-col" title={`${b.count} listing(s) around ${b.label}`}>
                              <div
                                className={`pk-bar${b.isMedianBucket ? " median" : ""}`}
                                style={{ height: Math.max(6, Math.round((b.pct / 100) * 20)) }}
                              />
                              <span className="pk-bar-lbl">{b.label}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {result.prediction.drivers?.length > 0 && (
                        <div className="pk-drivers">
                          {result.prediction.drivers.map((d, di) => (
                            <span
                              key={di}
                              className={`pk-driver ${d.impact === "up" ? "up" : "down"}`}
                              title={d.detail || ""}
                            >
                              {d.impact === "up" ? "▲ " : "▼ "}{d.label}
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Results Toolbar */}
            <div className="pk-toolbar">
              <select
                value={searchOptions.currency}
                onChange={e => updateToolbarOption("currency", e.target.value)}
                className="pk-select"
              >
                <option value="any">Any Currency</option>
                <option value="exalted">Exalted Orb</option>
                <option value="chaos">Chaos Orb</option>
                <option value="divine">Divine Orb</option>
              </select>
              <select
                value={searchOptions.status}
                onChange={e => updateToolbarOption("status", e.target.value)}
                className="pk-select"
              >
                {game === "poe2" && <option value="securable">Instant Buyout</option>}
                <option value="online">Online Only</option>
                <option value="any">Any Status</option>
              </select>
              <select
                value={searchOptions.indexed}
                onChange={e => updateToolbarOption("indexed", e.target.value)}
                className="pk-select"
              >
                <option value="any">Any Time</option>
                <option value="1hour">1 Hour</option>
                <option value="3hours">3 Hours</option>
                <option value="12hours">12 Hours</option>
                <option value="1day">1 Day</option>
                <option value="3days">3 Days</option>
                <option value="1week">1 Week</option>
              </select>

              <button type="button" className="pk-icon-btn bordered" onClick={() => triggerManualSearch()} title="Refresh">
                <Icon path={ICONS.refresh} size={13} />
              </button>
              {result.tradeUrl && (
                <>
                  <button type="button" className="pk-icon-btn bordered gold" onClick={handleTrackLive} title="Track Live in POE Kit">
                    <Icon path={ICONS.bolt} size={13} />
                  </button>
                  <button type="button" className="pk-icon-btn bordered" onClick={() => window.poeApi.openExternal(result.tradeUrl)} title="Open in Chrome">
                    <Icon path={ICONS.ext} size={12} />
                  </button>
                </>
              )}
            </div>

            {/* Dense Zebra-Striped Listings Table */}
            <div className="pk-table">
              <div className="pk-thead">
                <span />
                <span>Price</span>
                <span>iLvl</span>
                <span>Account</span>
                <span style={{ textAlign: "right" }}>Age</span>
                <span />
              </div>

              {result.prediction.comparables.length === 0 ? (
                <div className="pk-empty">No listings match. Try -20% or Any Currency.</div>
              ) : (
                result.prediction.comparables.map((comp, idx) => {
                  const compKey = getCompKey(comp, idx);
                  const isInspected = inspectedKeys.includes(compKey);
                  return (
                    <div key={compKey} className={`pk-row-wrap${isInspected ? " expanded" : ""}`}>
                      <div className="pk-trow">
                        <button
                          type="button"
                          className={`pk-icon-btn${isInspected ? " active" : ""}`}
                          onClick={() => toggleInspectListing(compKey)}
                          title={isInspected ? "Close side-by-side preview" : "Inspect mods side-by-side"}
                          aria-pressed={isInspected}
                        >
                          <Icon path={ICONS.eye} size={12} />
                        </button>

                        <InlinePrice
                          amount={comp.priceAmount}
                          currency={comp.priceCurrency}
                          currencyMap={currencyMap}
                        />

                        <span>{comp.ilvl ?? "—"}</span>
                        <span className="pk-seller">{comp.seller || "Unknown"}</span>
                        <span className="pk-age">{formatAge(comp.indexed)}</span>

                        <div className="pk-row-actions">
                          {comp.hideoutToken && (
                            <button type="button" className="pk-icon-btn gold" onClick={() => handleTravelHideout(comp)} title="Travel to seller hideout">
                              <Icon path={ICONS.home} size={12.5} />
                            </button>
                          )}
                          {comp.whisperMessage && (
                            <button type="button" className="pk-icon-btn" onClick={() => handleCopyWhisper(comp)} title="Copy whisper">
                              <Icon path={ICONS.copy} size={11.5} />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : null}
      </div>
      </div>

      {inspectedListings.length > 0 && (
        <aside className="pk-compare-dock" aria-label="Side-by-side listing comparison">
          {inspectedListings.length >= 2 && (
            <div className="pk-compare-dock-bar">
              <span className="pk-compare-count">
                Comparing {inspectedListings.length} listings
              </span>
              <button
                type="button"
                className="pk-compare-clear"
                onClick={() => setInspectedKeys([])}
              >
                Clear
              </button>
            </div>
          )}
          <div className="pk-compare-cards">
            {inspectedListings.map(({ key, comp }) => {
              const modItems = getListingDetailedMods(comp);
              return (
                <div key={key} className="pk-compare-card" data-testid="compare-card">
                  <div className="pk-preview-header">
                    <div className="pk-preview-title" style={{ color: getRarityColor(comp.frameType) }}>
                      {comp.itemTitle}
                    </div>
                    <button
                      type="button"
                      className="pk-icon-btn"
                      onClick={() => toggleInspectListing(key)}
                      title="Close preview"
                      aria-label={`Close ${comp.itemTitle || "listing"} preview`}
                    >
                      <Icon path={ICONS.close} size={13} />
                    </button>
                  </div>

                  <div className="pk-preview-meta">
                    <InlinePrice
                      amount={comp.priceAmount}
                      currency={comp.priceCurrency}
                      currencyMap={currencyMap}
                    />
                    <span>iLvl {comp.ilvl ?? "—"}</span>
                    <span className="pk-seller">{comp.seller || "Unknown"}</span>
                    <span className="pk-age">{formatAge(comp.indexed)}</span>
                  </div>

                  {(comp.emptyPrefixes > 0 || comp.emptySuffixes > 0) && (
                    <div className="pk-compare-affixes">
                      {comp.emptyPrefixes > 0 && (
                        <span className="pk-badge green">{comp.emptyPrefixes} Open P</span>
                      )}
                      {comp.emptySuffixes > 0 && (
                        <span className="pk-badge green">{comp.emptySuffixes} Open S</span>
                      )}
                    </div>
                  )}

                  {(comp.diff?.better?.length > 0 || comp.diff?.worse?.length > 0) && (
                    <div className="pk-detail-diffs">
                      {comp.diff.better.map((b, bi) => (
                        <span key={`b-${bi}`} className="pk-driver up">Yours: {b}</span>
                      ))}
                      {comp.diff.worse.map((w, wi) => (
                        <span key={`w-${wi}`} className="pk-driver down">{w}</span>
                      ))}
                    </div>
                  )}

                  <div className="pk-preview-mods">
                    {modItems.length === 0 ? (
                      <div className="pk-empty">No modifiers listed.</div>
                    ) : (
                      modItems.map((m, mi) => {
                        const badge = getAffixBadgeMeta(m);
                        return (
                          <div key={mi} className="pk-compare-mod-row">
                            {badge && (
                              <span className={`pk-tier ${badge.cls}`}>{badge.label}</span>
                            )}
                            <span className="pk-compare-mod-text">{m.text}</span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {(comp.hideoutToken || comp.whisperMessage) && (
                    <div className="pk-preview-actions">
                      {comp.hideoutToken && (
                        <button
                          type="button"
                          className="pk-preview-action gold"
                          onClick={() => handleTravelHideout(comp)}
                        >
                          <Icon path={ICONS.home} size={12} />
                          <span>Hideout</span>
                        </button>
                      )}
                      {comp.whisperMessage && (
                        <button
                          type="button"
                          className="pk-preview-action"
                          onClick={() => handleCopyWhisper(comp)}
                        >
                          <Icon path={ICONS.copy} size={12} />
                          <span>Copy Whisper</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </aside>
      )}
    </div>
  );
}
