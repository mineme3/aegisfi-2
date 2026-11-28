import crypto from "node:crypto";
import type {
  AuditVerdict,
  OffChainSnapshot,
  OnChainSnapshot,
  RiskFinding,
} from "@/lib/types";

export const RISK_FLAG_BITS = {
  MINT_AUTHORITY_ACTIVE: 1 << 0,
  FREEZE_AUTHORITY_ACTIVE: 1 << 1,
  TOKEN_2022_PERMANENT_DELEGATE: 1 << 2,
  HIGH_HOLDER_CONCENTRATION: 1 << 3,
  THIN_LIQUIDITY: 1 << 4,
  SITE_UNREACHABLE: 1 << 5,
  BROKEN_AUDIT_LINK: 1 << 6,
  CONTRADICTION_DETECTED: 1 << 7,
  MINT_MISSING: 1 << 8,
} as const;

export interface ScorerInput {
  tokenSymbol: string;
  onchain: OnChainSnapshot;
  offchain: OffChainSnapshot;
  llmContradictions?: string[];
}

export interface ScorerOutput {
  trustScore: number;
  verdict: AuditVerdict;
  hardBlocked: boolean;
  flagsBitmask: number;
  findings: RiskFinding[];
  spokenSummary: string;
  evidenceHashHex: string;
}

function clampScore(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

export function computeRiskScore(input: ScorerInput): ScorerOutput {
  let score = 100;
  let flagsBitmask = 0;
  let hardBlocked = false;
  const findings: RiskFinding[] = [];
  const { onchain, offchain } = input;

  if (!onchain.mintFound) {
    score -= 40;
    flagsBitmask |= RISK_FLAG_BITS.MINT_MISSING;
    hardBlocked = true;
    findings.push({
      source: "onchain",
      severity: "critical",
      code: "MINT_NOT_FOUND",
      title: "Mint account missing or invalid",
      detail: "The target address does not decode to a valid SPL Token or Token-2022 mint.",
      scoreDelta: -40,
    });
  } else {
    if (onchain.mintAuthorityActive) {
      score -= 30;
      flagsBitmask |= RISK_FLAG_BITS.MINT_AUTHORITY_ACTIVE;
      findings.push({
        source: "onchain",
        severity: "critical",
        code: "MINT_AUTH_ACTIVE",
        title: "Mint authority is still active",
        detail: "The issuer can mint unlimited new tokens and dilute holders.",
        scoreDelta: -30,
      });
    } else if (onchain.mintAuthorityActive === false) {
      findings.push({
        source: "onchain",
        severity: "positive",
        code: "MINT_AUTH_REVOKED",
        title: "Mint authority revoked",
        detail: "Fixed supply verified on-chain; no new tokens can be minted.",
        scoreDelta: 0,
      });
    }

    if (onchain.freezeAuthorityActive) {
      score -= 25;
      flagsBitmask |= RISK_FLAG_BITS.FREEZE_AUTHORITY_ACTIVE;
      findings.push({
        source: "onchain",
        severity: "critical",
        code: "FREEZE_AUTH_ACTIVE",
        title: "Freeze authority is active",
        detail: "The issuer can freeze holder token accounts and block selling.",
        scoreDelta: -25,
      });
    } else if (onchain.freezeAuthorityActive === false) {
      findings.push({
        source: "onchain",
        severity: "positive",
        code: "FREEZE_AUTH_REVOKED",
        title: "Freeze authority revoked",
        detail: "Holder token accounts cannot be frozen arbitrarily.",
        scoreDelta: 0,
      });
    }

    if (
      onchain.riskyExtensions.includes("PermanentDelegate") ||
      onchain.riskyExtensions.includes("NonTransferable")
    ) {
      score -= 35;
      flagsBitmask |= RISK_FLAG_BITS.TOKEN_2022_PERMANENT_DELEGATE;
      hardBlocked = true;
      findings.push({
        source: "onchain",
        severity: "critical",
        code: "TOKEN_2022_HIGH_RISK_EXT",
        title: "High-risk Token-2022 extension detected",
        detail: `Detected extensions: ${onchain.riskyExtensions.join(", ")}.`,
        scoreDelta: -35,
      });
    }

    if (
      (onchain.top1HolderPct !== null && onchain.top1HolderPct > 35) ||
      (onchain.top10HolderPct !== null && onchain.top10HolderPct > 75)
    ) {
      score -= 20;
      flagsBitmask |= RISK_FLAG_BITS.HIGH_HOLDER_CONCENTRATION;
      findings.push({
        source: "onchain",
        severity: "warning",
        code: "EXTREME_CONCENTRATION",
        title: "Extreme whale concentration",
        detail: `Top 1 holds ${onchain.top1HolderPct ?? "?"}%, Top 10 hold ${onchain.top10HolderPct ?? "?"}%.`,
        scoreDelta: -20,
      });
    } else if (onchain.top10HolderPct !== null && onchain.top10HolderPct > 50) {
      score -= 10;
      flagsBitmask |= RISK_FLAG_BITS.HIGH_HOLDER_CONCENTRATION;
      findings.push({
        source: "onchain",
        severity: "warning",
        code: "MODERATE_CONCENTRATION",
        title: "Elevated top-10 concentration",
        detail: `Top 10 accounts hold ${onchain.top10HolderPct}% of supply.`,
        scoreDelta: -10,
      });
    }

    if (!onchain.quoteAvailable || (onchain.estimatedImpactPct ?? 0) > 5) {
      score -= 15;
      flagsBitmask |= RISK_FLAG_BITS.THIN_LIQUIDITY;
      findings.push({
        source: "onchain",
        severity: "warning",
        code: "THIN_LIQUIDITY",
        title: "Thin DEX liquidity or high price impact",
        detail: onchain.quoteAvailable
          ? `Estimated swap impact is ${onchain.estimatedImpactPct}%.`
          : "No active DEX swap route found for this cluster.",
        scoreDelta: -15,
      });
    }
  }

  if (offchain.pagesCrawled === 0 && !offchain.siteReachable) {
    score -= 20;
    flagsBitmask |= RISK_FLAG_BITS.SITE_UNREACHABLE;
    findings.push({
      source: "firecrawl",
      severity: "warning",
      code: "SITE_UNREACHABLE",
      title: "Project website missing or unreachable",
      detail: "Firecrawl could not retrieve substantive documentation from the project URL.",
      scoreDelta: -20,
    });
  } else {
    findings.push({
      source: "firecrawl",
      severity: "positive",
      code: "SITE_VERIFIED",
      title: "Website crawled via Firecrawl",
      detail: `Crawled ${offchain.pagesCrawled} page(s) and extracted ${offchain.extractedClaims.length} claim(s).`,
      scoreDelta: 0,
    });
  }

  if (offchain.claimedAuditUrl && offchain.auditLinkValid === false) {
    score -= 30;
    flagsBitmask |= RISK_FLAG_BITS.BROKEN_AUDIT_LINK;
    hardBlocked = true;
    findings.push({
      source: "firecrawl",
      severity: "critical",
      code: "BROKEN_AUDIT_LINK",
      title: "Claimed security audit link is broken or fake",
      detail: `Audit URL ${offchain.claimedAuditUrl} failed live verification.`,
      scoreDelta: -30,
      evidenceUrl: offchain.claimedAuditUrl,
    });
  }

  if (offchain.githubUrl && offchain.githubReachable === false) {
    score -= 12;
    findings.push({
      source: "firecrawl",
      severity: "warning",
      code: "BROKEN_GITHUB_LINK",
      title: "Linked GitHub repository is unreachable",
      detail: `Repository ${offchain.githubUrl} did not resolve cleanly.`,
      scoreDelta: -12,
      evidenceUrl: offchain.githubUrl,
    });
  }

  const allContradictions = [
    ...offchain.contradictions,
    ...(input.llmContradictions ?? []),
  ];
  const uniqueContradictions = Array.from(new Set(allContradictions)).filter(Boolean);

  if (uniqueContradictions.length > 0) {
    score -= 35;
    flagsBitmask |= RISK_FLAG_BITS.CONTRADICTION_DETECTED;
    hardBlocked = true;
    for (const contradiction of uniqueContradictions) {
      findings.push({
        source: "cross_check",
        severity: "critical",
        code: "CHAIN_SITE_CONTRADICTION",
        title: "Off-chain claim contradicts on-chain state",
        detail: contradiction,
        scoreDelta: -35,
      });
    }
  }

  if (hardBlocked) {
    score = Math.min(score, 35);
  }

  const trustScore = clampScore(score);
  let verdict: AuditVerdict = "SAFE";
  if (hardBlocked || trustScore < 45) {
    verdict = "BLOCK";
  } else if (trustScore < 75) {
    verdict = "CAUTION";
  }

  const topCritical = findings.find((f) => f.severity === "critical")?.title;
  const topWarn = findings.find((f) => f.severity === "warning")?.title;

  let spokenSummary: string;
  if (verdict === "BLOCK") {
    spokenSummary = `Stop. AegisFi blocked ${input.tokenSymbol}. Trust score ${trustScore} out of 100. ${topCritical ?? "Critical risk flags detected"}. Do not sign without reviewing the audit.`;
  } else if (verdict === "CAUTION") {
    spokenSummary = `Caution on ${input.tokenSymbol}. Trust score ${trustScore} out of 100. ${topWarn ?? "Moderate risk signals found"}. Verify details before executing.`;
  } else {
    spokenSummary = `Verified ${input.tokenSymbol}. Trust score ${trustScore} out of 100. On-chain authorities and off-chain checks passed. Ready for guarded execution.`;
  }

  const evidencePayload = JSON.stringify({
    tokenSymbol: input.tokenSymbol,
    trustScore,
    verdict,
    flagsBitmask,
    onchain,
    offchain,
    findings: findings.map((f) => ({ code: f.code, delta: f.scoreDelta })),
  });
  const evidenceHashHex = crypto
    .createHash("sha256")
    .update(evidencePayload)
    .digest("hex");

  return {
    trustScore,
    verdict,
    hardBlocked,
    flagsBitmask,
    findings,
    spokenSummary,
    evidenceHashHex,
  };
}
