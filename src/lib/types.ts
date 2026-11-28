export interface DetailRow {
  label: string;
  value: string;
  className?: string;
}

export type AuditVerdict = "SAFE" | "CAUTION" | "BLOCK";

export interface OnChainSnapshot {
  mintFound: boolean;
  programOwner: "spl-token" | "token-2022" | "unknown";
  decimals: number | null;
  supplyFormatted: string | null;
  mintAuthorityActive: boolean | null;
  freezeAuthorityActive: boolean | null;
  top1HolderPct: number | null;
  top10HolderPct: number | null;
  riskyExtensions: string[];
  quoteAvailable: boolean;
  estimatedImpactPct: number | null;
  existingAttestation?: {
    pda: string;
    trustScore: number;
    verdict: AuditVerdict;
    flagsBitmask: number;
    evidenceHashHex: string;
    updatedAt: number;
  } | null;
}

export interface OffChainSnapshot {
  siteReachable: boolean;
  pagesCrawled: number;
  claimedAuditUrl: string | null;
  auditLinkValid: boolean | null;
  githubUrl: string | null;
  githubReachable: boolean | null;
  extractedClaims: string[];
  contradictions: string[];
}

export interface RiskFinding {
  source: "onchain" | "firecrawl" | "cross_check" | "simulation";
  severity: "critical" | "warning" | "info" | "positive";
  code: string;
  title: string;
  detail: string;
  scoreDelta: number;
  evidenceUrl?: string;
}

export interface AgentTraceStep {
  id: string;
  tool: string;
  status: "completed" | "warning" | "error";
  summary: string;
  timestamp: string;
}

export interface AuditResult {
  scanId: string;
  mintAddress: string | null;
  projectUrl: string | null;
  cluster: "devnet" | "mainnet-beta";
  tokenSymbol: string;
  tokenName: string;
  trustScore: number;
  verdict: AuditVerdict;
  hardBlocked: boolean;
  flagsBitmask: number;
  evidenceHashHex: string;
  attestationPda: string | null;
  attestationTx: string | null;
  spokenSummary: string;
  findings: RiskFinding[];
  agentTrace: AgentTraceStep[];
  onchainSnapshot: OnChainSnapshot;
  offchainSnapshot: OffChainSnapshot;
  degradedSources: string[];
  createdAt: string;
}

export type TxActionType =
  | "vault_init"
  | "vault_deposit"
  | "vault_withdraw"
  | "guarded_payout"
  | "override_payout";

export interface TxReceiptRecord {
  id: string;
  scanId?: string;
  walletAddress: string;
  cluster: string;
  actionType: TxActionType;
  mintAddress?: string;
  destinationAddress?: string;
  amountLamports: string;
  txSignature: string;
  overrideUsed: boolean;
  createdAt: string;
}

export interface GuardVaultAccount {
  address: string;
  owner: string;
  lamports: string;
  spendableLamports: string;
  dailyLimitLamports: string;
  spentTodayLamports: string;
  lastResetTs: number;
  overrideCount: number;
  minTrustScore: number;
  isPaused: boolean;
  bump: number;
}

export interface TokenAttestationAccount {
  address: string;
  mint: string;
  attester: string;
  trustScore: number;
  verdict: AuditVerdict;
  flagsBitmask: number;
  evidenceHashHex: string;
  updatedAt: number;
  bump: number;
}

export type ReactionType = 1 | 2;

export interface OnChainProjectPost {
  address: string;
  author: string;
  tokenMint: string;
  postId: number;
  metadataUri: string;
  trustScore: number;
  bullishVotes: number;
  rugFlags: number;
  createdAt: number;
  bump: number;
}

export interface OnChainUserReaction {
  address: string;
  reactor: string;
  post: string;
  reactionType: ReactionType;
  bump: number;
}
