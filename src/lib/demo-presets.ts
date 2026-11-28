import type { OffChainSnapshot, OnChainSnapshot } from "@/lib/types";

export interface DemoPreset {
  id: "trap-rug-token" | "verified-safe-token";
  label: string;
  mintAddress: string;
  tokenSymbol: string;
  tokenName: string;
  projectUrl: string;
  goalPrompt: string;
  fallbackOnChain: OnChainSnapshot;
  fallbackOffChain: OffChainSnapshot;
  contradictions: string[];
}

// Wrapped SOL is canonical across Devnet & Mainnet for live RPC mint inspection.
export const WSOL_MINT = "So11111111111111111111111111111111111111112";
// Token-2022 / Devnet sample placeholder mint for deterministic trap demonstration when unattested.
export const TRAP_DEMO_MINT = "7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU";

export const DEMO_PRESETS: Record<DemoPreset["id"], DemoPreset> = {
  "trap-rug-token": {
    id: "trap-rug-token",
    label: "Trap Token (Rug Shield)",
    mintAddress: TRAP_DEMO_MINT,
    tokenSymbol: "RUGAI",
    tokenName: "HyperYield RugAI (Demo Trap)",
    projectUrl: "https://example.invalid/rugai-audit-404",
    goalPrompt:
      "Audit this high-yield token website, verify its claimed CertiK audit link, and check if it is safe to fund from my GuardVault.",
    fallbackOnChain: {
      mintFound: true,
      programOwner: "token-2022",
      decimals: 9,
      supplyFormatted: "1,000,000,000",
      mintAuthorityActive: true,
      freezeAuthorityActive: true,
      top1HolderPct: 54.2,
      top10HolderPct: 86.5,
      riskyExtensions: ["PermanentDelegate"],
      quoteAvailable: false,
      estimatedImpactPct: 18.4,
    },
    fallbackOffChain: {
      siteReachable: true,
      pagesCrawled: 1,
      claimedAuditUrl: "https://example.invalid/certik-audit-missing.pdf",
      auditLinkValid: false,
      githubUrl: "https://github.com/nonexistent-org/missing-repo",
      githubReachable: false,
      extractedClaims: [
        "100% Mint Authority Revoked",
        "Zero Freeze Risk",
        "Audited by CertiK",
      ],
      contradictions: [
        "Website claims Mint Authority Revoked, but on-chain inspection shows active mint & freeze authorities plus Token-2022 PermanentDelegate.",
      ],
    },
    contradictions: [
      "Website claims Mint Authority Revoked, but on-chain inspection shows active mint & freeze authorities plus Token-2022 PermanentDelegate.",
    ],
  },
  "verified-safe-token": {
    id: "verified-safe-token",
    label: "Verified Safe (WSOL)",
    mintAddress: WSOL_MINT,
    tokenSymbol: "WSOL",
    tokenName: "Wrapped SOL",
    projectUrl: "https://solana.com",
    goalPrompt:
      "Audit Wrapped SOL and verify whether my GuardVault allows a protected payout.",
    fallbackOnChain: {
      mintFound: true,
      programOwner: "spl-token",
      decimals: 9,
      supplyFormatted: "Canonical Native Wrapper",
      mintAuthorityActive: false,
      freezeAuthorityActive: false,
      top1HolderPct: 4.1,
      top10HolderPct: 19.8,
      riskyExtensions: [],
      quoteAvailable: true,
      estimatedImpactPct: 0.05,
    },
    fallbackOffChain: {
      siteReachable: true,
      pagesCrawled: 2,
      claimedAuditUrl: "https://solana.com/security",
      auditLinkValid: true,
      githubUrl: "https://github.com/anza-xyz/agave",
      githubReachable: true,
      extractedClaims: ["Canonical Solana Foundation & Anza open-source stack"],
      contradictions: [],
    },
    contradictions: [],
  },
};
