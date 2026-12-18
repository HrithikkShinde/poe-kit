import React from "react";
import { Box, Stack, Tooltip, Typography } from "@mui/material";

const parseFallbackPrice = item => {
  if (
    item.priceAmount !== undefined &&
    item.priceAmount !== null &&
    item.priceCurrency
  ) {
    return {
      amount: item.priceAmount,
      currency: String(item.priceCurrency).toLowerCase(),
    };
  }
  if (typeof item.price === "string" && item.price.trim()) {
    const match = item.price.trim().match(/^([\d.,]+)\s+(.+)$/);
    if (match) {
      return { amount: match[1], currency: match[2].trim().toLowerCase() };
    }
  }
  return { amount: null, currency: "" };
};

const getCurrencyAccent = currency => {
  if (currency === "mirror" || currency === "divine") {
    return {
      bg: "rgba(250, 204, 21, 0.14)",
      border: "rgba(250, 204, 21, 0.45)",
      amountColor: "#fde047",
      labelColor: "#fef08a",
    };
  }
  if (currency === "exalted" || currency === "annul") {
    return {
      bg: "rgba(245, 158, 11, 0.15)",
      border: "rgba(245, 158, 11, 0.48)",
      amountColor: "#fbbf24",
      labelColor: "#fde68a",
    };
  }
  if (currency === "chaos" || currency === "vaal" || currency === "alch") {
    return {
      bg: "rgba(148, 163, 184, 0.14)",
      border: "rgba(148, 163, 184, 0.38)",
      amountColor: "#f1f5f9",
      labelColor: "#cbd5e1",
    };
  }
  return {
    bg: "rgba(56, 189, 248, 0.12)",
    border: "rgba(56, 189, 248, 0.35)",
    amountColor: "#e0f2fe",
    labelColor: "#bae6fd",
  };
};

export default function PriceBadge({ item, currencyMap = {}, compact = false }) {
  const { amount, currency } = parseFallbackPrice(item);

  if (amount === null || !currency) {
    return (
      <Typography variant="caption" color="text.secondary">
        No Price
      </Typography>
    );
  }

  const meta = currencyMap[currency] || null;
  const accent = getCurrencyAccent(currency);
  const displayName = meta?.text
    ? meta.text.replace(/^Orb of /i, "").replace(/ Orb$/i, "")
    : currency;

  return (
    <Tooltip title={meta?.text ? `${amount} × ${meta.text}` : `${amount} ${currency}`}>
      <Stack
        direction="row"
        spacing={0.75}
        alignItems="center"
        sx={{
          display: "inline-flex",
          px: compact ? 1 : 1.35,
          py: compact ? 0.25 : 0.45,
          borderRadius: 1.75,
          bgcolor: accent.bg,
          border: `1px solid ${accent.border}`,
          fontVariantNumeric: "tabular-nums",
        }}
      >
        <Typography
          sx={{
            fontWeight: 800,
            fontSize: compact ? 13 : 16,
            lineHeight: 1,
            color: accent.amountColor,
          }}
        >
          {amount}
        </Typography>

        {meta?.image && (
          <Box
            component="img"
            src={meta.image}
            alt={meta.text || currency}
            sx={{
              width: compact ? 18 : 22,
              height: compact ? 18 : 22,
              objectFit: "contain",
              flexShrink: 0,
              filter: "drop-shadow(0 1px 2px rgba(0,0,0,0.6))",
            }}
          />
        )}

        <Typography
          sx={{
            fontWeight: 600,
            fontSize: compact ? 11 : 12.5,
            lineHeight: 1,
            color: accent.labelColor,
            textTransform: "capitalize",
            whiteSpace: "nowrap",
          }}
        >
          {displayName}
        </Typography>
      </Stack>
    </Tooltip>
  );
}
