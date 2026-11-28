import { address, isAddress, type Address } from "@solana/kit";
import {
  decodeTokenAttestation,
  findTokenAttestationPda,
} from "@/lib/solana/aegis-program";
import { createServerRpc, type SolanaCluster } from "@/lib/solana/rpc";
import type { OnChainSnapshot } from "@/lib/types";

const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
const WSOL_MINT = "So11111111111111111111111111111111111111112";
const USDC_MAINNET_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

const EXTENSION_LABELS: Record<string, string> = {
  permanentDelegate: "PermanentDelegate",
  nonTransferable: "NonTransferable",
  transferHook: "TransferHook",
  mintCloseAuthority: "MintCloseAuthority",
  defaultAccountState: "DefaultAccountState",
  confidentialTransferMint: "ConfidentialTransferMint",
  pausable: "Pausable",
};

interface ParsedMintInfo {
  decimals?: number;
  mintAuthority?: string | null;
  freezeAuthority?: string | null;
  supply?: string;
  extensions?: Array<{ extension?: string }>;
}

function formatSupply(rawSupply: string, decimals: number): string {
  try {
    const raw = BigInt(rawSupply);
    if (decimals === 0) return raw.toLocaleString("en-US");
    const divisor = 10n ** BigInt(decimals);
    const whole = raw / divisor;
    return whole.toLocaleString("en-US");
  } catch {
    return rawSupply;
  }
}

async function checkDexLiquidity(
  mintAddress: string,
  cluster: SolanaCluster,
): Promise<{ quoteAvailable: boolean; estimatedImpactPct: number | null }> {
  if (mintAddress === WSOL_MINT) {
    return { quoteAvailable: true, estimatedImpactPct: 0.05 };
  }
  if (cluster === "devnet") {
    return { quoteAvailable: false, estimatedImpactPct: null };
  }
  try {
    const inputMint = WSOL_MINT;
    const outputMint =
      mintAddress === inputMint ? USDC_MAINNET_MINT : mintAddress;
    const url = `https://lite-api.jup.ag/swap/v1/quote?inputMint=${inputMint}&outputMint=${outputMint}&amount=100000000&slippageBps=100`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) {
      return { quoteAvailable: false, estimatedImpactPct: null };
    }
    const json = (await res.json()) as { priceImpactPct?: string };
    const impact = json.priceImpactPct
      ? Math.abs(Number.parseFloat(json.priceImpactPct) * 100)
      : 0.5;
    return {
      quoteAvailable: true,
      estimatedImpactPct: Number.isFinite(impact)
        ? Number(impact.toFixed(2))
        : 0.5,
    };
  } catch {
    return { quoteAvailable: false, estimatedImpactPct: null };
  }
}

export interface InspectSolanaResult {
  snapshot: OnChainSnapshot;
  degraded: boolean;
}

export async function inspectSolanaMint(
  mintInput: string,
  cluster: SolanaCluster = "devnet",
): Promise<InspectSolanaResult> {
  if (!isAddress(mintInput)) {
    return {
      degraded: false,
      snapshot: {
        mintFound: false,
        programOwner: "unknown",
        decimals: null,
        supplyFormatted: null,
        mintAuthorityActive: null,
        freezeAuthorityActive: null,
        top1HolderPct: null,
        top10HolderPct: null,
        riskyExtensions: [],
        quoteAvailable: false,
        estimatedImpactPct: null,
        existingAttestation: null,
      },
    };
  }

  const mintAddr: Address = address(mintInput);
  const rpc = createServerRpc(cluster);

  try {
    const attestationPda = await findTokenAttestationPda(mintAddr);
    const [mintAccRes, attestationAccRes, dexQuote] = await Promise.all([
      rpc.getAccountInfo(mintAddr, { encoding: "jsonParsed" }).send(),
      rpc.getAccountInfo(attestationPda, { encoding: "base64" }).send(),
      checkDexLiquidity(mintAddr, cluster),
    ]);

    let existingAttestation: OnChainSnapshot["existingAttestation"] = null;
    if (attestationAccRes.value) {
      const bytes = Uint8Array.from(
        Buffer.from(attestationAccRes.value.data[0], "base64"),
      );
      const decoded = decodeTokenAttestation(attestationPda, bytes);
      if (decoded) {
        existingAttestation = {
          pda: decoded.address,
          trustScore: decoded.trustScore,
          verdict: decoded.verdict,
          flagsBitmask: decoded.flagsBitmask,
          evidenceHashHex: decoded.evidenceHashHex,
          updatedAt: decoded.updatedAt,
        };
      }
    }

    const account = mintAccRes.value;
    if (!account) {
      return {
        degraded: false,
        snapshot: {
          mintFound: false,
          programOwner: "unknown",
          decimals: null,
          supplyFormatted: null,
          mintAuthorityActive: null,
          freezeAuthorityActive: null,
          top1HolderPct: null,
          top10HolderPct: null,
          riskyExtensions: [],
          quoteAvailable: false,
          estimatedImpactPct: null,
          existingAttestation,
        },
      };
    }

    const ownerStr = String(account.owner);
    const programOwner: OnChainSnapshot["programOwner"] =
      ownerStr === SPL_TOKEN_PROGRAM
        ? "spl-token"
        : ownerStr === TOKEN_2022_PROGRAM
          ? "token-2022"
          : "unknown";

    const parsedData = account.data as unknown as {
      parsed?: { type?: string; info?: ParsedMintInfo };
    };
    const info = parsedData?.parsed?.info;
    const isMint = parsedData?.parsed?.type === "mint" && Boolean(info);

    if (!isMint || !info) {
      return {
        degraded: false,
        snapshot: {
          mintFound: false,
          programOwner,
          decimals: null,
          supplyFormatted: null,
          mintAuthorityActive: null,
          freezeAuthorityActive: null,
          top1HolderPct: null,
          top10HolderPct: null,
          riskyExtensions: [],
          quoteAvailable: false,
          estimatedImpactPct: null,
          existingAttestation,
        },
      };
    }

    const decimals = info.decimals ?? 0;
    const rawSupplyStr = info.supply ?? "0";
    const supplyNum = Number(rawSupplyStr);

    const riskyExtensions = (info.extensions ?? [])
      .map((ext) => ext.extension ?? "")
      .map((name) => EXTENSION_LABELS[name])
      .filter((label): label is string => Boolean(label));

    let top1HolderPct: number | null = null;
    let top10HolderPct: number | null = null;

    try {
      const largest = await rpc.getTokenLargestAccounts(mintAddr).send();
      if (supplyNum > 0 && largest.value.length > 0) {
        const amounts = largest.value.map((v) => Number(v.amount));
        top1HolderPct = Number(((amounts[0] / supplyNum) * 100).toFixed(2));
        const top10Sum = amounts.slice(0, 10).reduce((a, b) => a + b, 0);
        top10HolderPct = Number(((top10Sum / supplyNum) * 100).toFixed(2));
      }
    } catch {
      // Some RPC nodes reject getTokenLargestAccounts for very high-holder canonical mints (e.g. WSOL).
    }

    return {
      degraded: false,
      snapshot: {
        mintFound: true,
        programOwner,
        decimals,
        supplyFormatted: formatSupply(rawSupplyStr, decimals),
        mintAuthorityActive: Boolean(info.mintAuthority),
        freezeAuthorityActive: Boolean(info.freezeAuthority),
        top1HolderPct,
        top10HolderPct,
        riskyExtensions,
        quoteAvailable: dexQuote.quoteAvailable,
        estimatedImpactPct: dexQuote.estimatedImpactPct,
        existingAttestation,
      },
    };
  } catch {
    return {
      degraded: true,
      snapshot: {
        mintFound: false,
        programOwner: "unknown",
        decimals: null,
        supplyFormatted: null,
        mintAuthorityActive: null,
        freezeAuthorityActive: null,
        top1HolderPct: null,
        top10HolderPct: null,
        riskyExtensions: [],
        quoteAvailable: false,
        estimatedImpactPct: null,
        existingAttestation: null,
      },
    };
  }
}
