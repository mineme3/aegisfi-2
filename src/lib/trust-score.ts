export type TrustTier = "safe" | "caution" | "risk";

export interface TrustScoreMeta {
  score: number;
  tier: TrustTier;
  label: "Safe" | "Caution" | "High Risk";
  badgeClass: string;
  textClass: string;
  barClass: string;
  accentHex: string;
}

export const TRUST_SCORE_THRESHOLDS = {
  safeMin: 70,
  cautionMin: 40,
} as const;

/** Clamps a numeric score into the 0–100 integer range. */
export function clampTrustScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}

/**
 * Returns unified rating label, color classes, and accent hex for a 0–100 trust score:
 * 0–39 High Risk (Red), 40–69 Caution (Amber), 70–100 Safe (Emerald).
 */
export function getTrustScoreMeta(rawScore: number): TrustScoreMeta {
  const score = clampTrustScore(rawScore);

  if (score >= TRUST_SCORE_THRESHOLDS.safeMin) {
    return {
      score,
      tier: "safe",
      label: "Safe",
      badgeClass: "border-[#00C995]/30 bg-[#00C995]/10 text-[#00C995]",
      textClass: "text-[#00C995]",
      barClass: "bg-[#00C995]",
      accentHex: "#00C995",
    };
  }

  if (score >= TRUST_SCORE_THRESHOLDS.cautionMin) {
    return {
      score,
      tier: "caution",
      label: "Caution",
      badgeClass: "border-amber-500/30 bg-amber-500/10 text-amber-400",
      textClass: "text-amber-400",
      barClass: "bg-amber-400",
      accentHex: "#FBBF24",
    };
  }

  return {
    score,
    tier: "risk",
    label: "High Risk",
    badgeClass: "border-[#F05252]/30 bg-[#F05252]/10 text-[#F05252]",
    textClass: "text-[#F05252]",
    barClass: "bg-[#F05252]",
    accentHex: "#F05252",
  };
}

/** Formats a Solana address with middle ellipsis (e.g., So11...1111). */
export function formatMiddleAddress(
  value: string,
  head = 4,
  tail = 4,
): string {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length <= head + tail + 3) {
    return trimmed;
  }
  return `${trimmed.slice(0, head)}...${trimmed.slice(-tail)}`;
}
