import React, { useEffect, useState } from "react";
import { getRarityColor } from "../theme.js";
import "./alertPopup.css";

const tierCls = tier => {
  const t = String(tier || "").toUpperCase();
  if (t.startsWith("P")) return "p";
  if (t.startsWith("S")) return "s";
  return "other";
};

export default function AlertPopup() {
  const [item, setItem] = useState(null);
  const [travelError, setTravelError] = useState(null);
  const [traveling, setTraveling] = useState(false);
  const [currencyMaps, setCurrencyMaps] = useState({ poe1: {}, poe2: {} });

  useEffect(() => {
    Promise.all([
      window.poeApi.getCurrencies("poe1").catch(() => ({})),
      window.poeApi.getCurrencies("poe2").catch(() => ({})),
    ]).then(([c1, c2]) => {
      setCurrencyMaps({ poe1: c1 || {}, poe2: c2 || {} });
    });

    const unsub = window.poeApi.onAlertPopupShow(nextItem => {
      if (nextItem) {
        setTravelError(null);
        setItem(nextItem);
      }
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

  const game = item?.game === "poe1" ? "poe1" : "poe2";
  const rarityColor = getRarityColor(item?.frameType ?? 2);
  const curKey = String(item?.priceCurrency || "").toLowerCase();
  const curMeta = currencyMaps[game]?.[curKey];

  const enchantMods = Array.isArray(item?.enchantMods) ? item.enchantMods : [];
  const implicitMods = Array.isArray(item?.implicitMods) ? item.implicitMods : [];
  const runeMods = Array.isArray(item?.runeMods) ? item.runeMods : [];
  const fracturedMods = Array.isArray(item?.fracturedMods) ? item.fracturedMods : [];
  const desecratedMods = Array.isArray(item?.desecratedMods) ? item.desecratedMods : [];
  const explicitMods = Array.isArray(item?.explicitModsDetailed)
    ? item.explicitModsDetailed
    : Array.isArray(item?.mods)
      ? item.mods.map(t => ({ text: t, tier: null }))
      : [];
  const craftedMods = Array.isArray(item?.craftedMods) ? item.craftedMods : [];
  const combatStats = Array.isArray(item?.combatStats) ? item.combatStats : [];

  const hasTop = enchantMods.length > 0 || implicitMods.length > 0 || runeMods.length > 0;
  const hasBottom =
    fracturedMods.length > 0 ||
    desecratedMods.length > 0 ||
    explicitMods.length > 0 ||
    craftedMods.length > 0;

  const handleOpenMain = () => {
    window.poeApi.showMainWindow();
    window.poeApi.hideAlertPopup();
  };

  const handleTravel = async e => {
    e.stopPropagation();
    if (!item?.hideoutToken) return;
    setTraveling(true);
    setTravelError(null);
    try {
      await window.poeApi.travelToHideout({ game, token: item.hideoutToken });
      window.poeApi.hideAlertPopup();
    } catch {
      setTravelError("Could not travel to hideout. Try again.");
    } finally {
      setTraveling(false);
    }
  };

  const handleCopy = e => {
    e.stopPropagation();
    if (!item?.whisperMessage) return;
    window.poeApi.copyToClipboard(item.whisperMessage);
    window.poeApi.hideAlertPopup();
  };

  return (
    <div
      className={`pa-card ${game}`}
      onClick={handleOpenMain}
      onMouseEnter={() => window.poeApi.setAlertPopupHover?.(true)}
      onMouseLeave={() => window.poeApi.setAlertPopupHover?.(false)}
    >
      {/* Top Bar */}
      <div className="pa-top">
        <div className="pa-top-left">
          <span className="pa-game">{game === "poe2" ? "PoE 2" : "PoE 1"}</span>
          <span className="pa-search">{item?.searchName || "Live Search Match"}</span>
        </div>
        <button
          type="button"
          className="pa-close"
          onClick={e => {
            e.stopPropagation();
            window.poeApi.hideAlertPopup();
          }}
          title="Dismiss"
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
            <line x1="18" y1="6" x2="6" y2="18" />
            <line x1="6" y1="6" x2="18" y2="18" />
          </svg>
        </button>
      </div>

      {/* Item Header + Price */}
      <div className="pa-head">
        {item?.icon && <img className="pa-icon" src={item.icon} alt="" />}
        <div className="pa-head-mid">
          <div className="pa-title" style={{ color: rarityColor }}>
            {item?.itemTitle || "New Listing Found"}
          </div>
          <div className="pa-sub">
            {item?.ilvl && <span>iLvl {item.ilvl}</span>}
            {item?.reqLevel && <span>Req {item.reqLevel}</span>}
            {item?.corrupted && <span style={{ color: "#f08080" }}>Corrupted</span>}
            {combatStats.map(st => (
              <span key={st.label} style={{ color: "#d8d2c6" }}>
                {st.label} {st.value}
              </span>
            ))}
          </div>
        </div>
        {item?.price && (
          <div className="pa-price">
            <span>{item.priceAmount ?? item.price}</span>
            {curMeta?.image ? (
              <img src={curMeta.image} alt={curMeta.text || curKey} title={curMeta.text || curKey} />
            ) : (
              <span>{item.priceCurrency || ""}</span>
            )}
          </div>
        )}
      </div>

      {/* Full Mod Breakdown */}
      <div className="pa-mods">
        {hasTop || hasBottom ? (
          <>
            {enchantMods.map((m, i) => (
              <div key={`en-${i}`} className="pa-mod-line enchant">{m}</div>
            ))}
            {implicitMods.map((m, i) => (
              <div key={`im-${i}`} className="pa-mod-line implicit">{m}</div>
            ))}
            {runeMods.map((m, i) => (
              <div key={`rn-${i}`} className="pa-mod-line rune">{m} (rune)</div>
            ))}
            {hasTop && hasBottom && <div className="pa-mod-sep" />}
            {fracturedMods.map((m, i) => (
              <div key={`fr-${i}`} className="pa-mod-line fractured">{m}</div>
            ))}
            {desecratedMods.map((m, i) => (
              <div key={`ds-${i}`} className="pa-mod-line desecrated">{m}</div>
            ))}
            {explicitMods.map((m, i) => (
              <div key={`ex-${i}`} className="pa-mod-line">
                {m.tier && <span className={`pa-tier ${tierCls(m.tier)}`}>{m.tier}</span>}
                <span>{m.text}</span>
              </div>
            ))}
            {craftedMods.map((m, i) => (
              <div key={`cr-${i}`} className="pa-mod-line crafted">{m}</div>
            ))}
            {(item?.emptyPrefixes > 0 || item?.emptySuffixes > 0 || item?.totalEleRes > 0) && (
              <div className="pa-summary">
                {item.emptyPrefixes > 0 && (
                  <span className="pa-chip open">{item.emptyPrefixes} Open P</span>
                )}
                {item.emptySuffixes > 0 && (
                  <span className="pa-chip open">{item.emptySuffixes} Open S</span>
                )}
                {item.totalEleRes > 0 && (
                  <span className="pa-chip res">+{item.totalEleRes}% Ele Res</span>
                )}
              </div>
            )}
          </>
        ) : (
          <div className="pa-empty-mods">No modifier details returned</div>
        )}
      </div>

      {/* Footer: Seller / Gold Fee + Quick Actions */}
      <div className="pa-foot">
        <span className="pa-seller">
          {[
            item?.seller || null,
            item?.goldFee ? `Fee ${item.goldFee.toLocaleString()}g` : null,
          ]
            .filter(Boolean)
            .join(" · ") || "Click card to open POE Kit"}
        </span>
        <div className="pa-actions">
          {travelError && <span className="pa-error">{travelError}</span>}
          {item?.whisperMessage && (
            <button type="button" className="pa-btn" onClick={handleCopy}>
              Whisper
            </button>
          )}
          {item?.hideoutToken && (
            <button type="button" className="pa-btn primary" onClick={handleTravel} disabled={traveling}>
              Hideout
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
