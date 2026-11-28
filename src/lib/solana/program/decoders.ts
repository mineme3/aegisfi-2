import type { Address } from "@solana/kit";
import {
  ACCOUNT_DISCRIMINATORS,
  addressCodec,
  boolCodec,
  borshStringCodec,
  bytes32Codec,
  getStructCodec,
  hasDiscriminator,
  i64Codec,
  u8Codec,
  u8ToVerdict,
  u32Codec,
  u64Codec,
} from "./idl";
import type {
  GuardVaultAccount,
  OnChainProjectPost,
  OnChainUserReaction,
  ReactionType,
  TokenAttestationAccount,
} from "@/lib/types";

export const GUARD_VAULT_SPACE = 103n;
export const TOKEN_ATTESTATION_SPACE = 151n;

const guardVaultCodec = getStructCodec([
  ["owner", addressCodec],
  ["dailyLimitLamports", u64Codec],
  ["spentTodayLamports", u64Codec],
  ["lastResetTs", i64Codec],
  ["overrideCount", u32Codec],
  ["minTrustScore", u8Codec],
  ["isPaused", boolCodec],
  ["bump", u8Codec],
  ["_reserved", bytes32Codec],
]);

const tokenAttestationCodec = getStructCodec([
  ["mint", addressCodec],
  ["attester", addressCodec],
  ["evidenceHash", bytes32Codec],
  ["updatedAt", i64Codec],
  ["flagsBitmask", u32Codec],
  ["trustScore", u8Codec],
  ["verdict", u8Codec],
  ["bump", u8Codec],
  ["_reserved", bytes32Codec],
]);

const projectPostCodec = getStructCodec([
  ["author", addressCodec],
  ["tokenMint", addressCodec],
  ["postId", u64Codec],
  ["metadataUri", borshStringCodec],
  ["trustScore", u8Codec],
  ["bullishVotes", u64Codec],
  ["rugFlags", u64Codec],
  ["createdAt", i64Codec],
  ["bump", u8Codec],
]);

const userReactionCodec = getStructCodec([
  ["reactor", addressCodec],
  ["post", addressCodec],
  ["reactionType", u8Codec],
  ["bump", u8Codec],
]);

function bytesToHex(bytes: number[]): string {
  return bytes.map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function decodeGuardVault(
  pdaAddress: Address,
  data: Uint8Array,
  lamports: bigint,
  minRentLamports = 1_650_000n,
): GuardVaultAccount | null {
  if (
    data.length < Number(GUARD_VAULT_SPACE) ||
    !hasDiscriminator(data, ACCOUNT_DISCRIMINATORS.guardVault)
  ) {
    return null;
  }
  const decoded = guardVaultCodec.decode(data.subarray(8));
  const spendable = lamports > minRentLamports ? lamports - minRentLamports : 0n;

  return {
    address: pdaAddress,
    owner: decoded.owner,
    lamports: lamports.toString(),
    spendableLamports: spendable.toString(),
    dailyLimitLamports: decoded.dailyLimitLamports.toString(),
    spentTodayLamports: decoded.spentTodayLamports.toString(),
    lastResetTs: Number(decoded.lastResetTs),
    overrideCount: decoded.overrideCount,
    minTrustScore: decoded.minTrustScore,
    isPaused: decoded.isPaused,
    bump: decoded.bump,
  };
}

export function decodeTokenAttestation(
  pdaAddress: Address,
  data: Uint8Array,
): TokenAttestationAccount | null {
  if (
    data.length < Number(TOKEN_ATTESTATION_SPACE) ||
    !hasDiscriminator(data, ACCOUNT_DISCRIMINATORS.tokenAttestation)
  ) {
    return null;
  }
  const decoded = tokenAttestationCodec.decode(data.subarray(8));
  return {
    address: pdaAddress,
    mint: decoded.mint,
    attester: decoded.attester,
    evidenceHashHex: bytesToHex(decoded.evidenceHash),
    updatedAt: Number(decoded.updatedAt),
    flagsBitmask: decoded.flagsBitmask,
    trustScore: decoded.trustScore,
    verdict: u8ToVerdict(decoded.verdict),
    bump: decoded.bump,
  };
}

export function decodeProjectPost(
  pdaAddress: Address,
  data: Uint8Array,
): OnChainProjectPost | null {
  if (!hasDiscriminator(data, ACCOUNT_DISCRIMINATORS.projectPost)) {
    return null;
  }
  try {
    const decoded = projectPostCodec.decode(data.subarray(8));
    return {
      address: pdaAddress,
      author: decoded.author,
      tokenMint: decoded.tokenMint,
      postId: Number(decoded.postId),
      metadataUri: decoded.metadataUri,
      trustScore: decoded.trustScore,
      bullishVotes: Number(decoded.bullishVotes),
      rugFlags: Number(decoded.rugFlags),
      createdAt: Number(decoded.createdAt),
      bump: decoded.bump,
    };
  } catch {
    return null;
  }
}

export function decodeUserReaction(
  pdaAddress: Address,
  data: Uint8Array,
): OnChainUserReaction | null {
  if (!hasDiscriminator(data, ACCOUNT_DISCRIMINATORS.userReaction)) {
    return null;
  }
  try {
    const decoded = userReactionCodec.decode(data.subarray(8));
    return {
      address: pdaAddress,
      reactor: decoded.reactor,
      post: decoded.post,
      reactionType: (decoded.reactionType === 2 ? 2 : 1) as ReactionType,
      bump: decoded.bump,
    };
  } catch {
    return null;
  }
}
