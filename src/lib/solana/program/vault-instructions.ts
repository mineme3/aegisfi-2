import { AccountRole, type Address, type Instruction } from "@solana/kit";
import {
  boolCodec,
  concatBytes,
  getAegisProgramId,
  IX_DISCRIMINATORS,
  SYSTEM_PROGRAM_ADDRESS,
  u8Codec,
  u32Codec,
  u64Codec,
  verdictToU8,
} from "./idl";
import { findGuardVaultPda, findTokenAttestationPda } from "./pdas";
import type { AuditVerdict } from "@/lib/types";

export function hexToBytes32(hex: string): Uint8Array {
  const clean = hex.trim().replace(/^0x/, "");
  if (!/^[0-9a-fA-F]{64}$/.test(clean)) {
    throw new Error("evidenceHashHex must be a 64-character hex SHA-256 string");
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export async function buildInitializeVaultInstruction(params: {
  owner: Address;
  minTrustScore: number;
  dailyLimitLamports: bigint;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const vault = await findGuardVaultPda(params.owner, programAddress);

  return {
    programAddress,
    accounts: [
      { address: params.owner, role: AccountRole.WRITABLE_SIGNER },
      { address: vault, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      IX_DISCRIMINATORS.initializeVault,
      u8Codec.encode(params.minTrustScore),
      u64Codec.encode(params.dailyLimitLamports),
    ),
  };
}

export async function buildDepositVaultInstruction(params: {
  owner: Address;
  amountLamports: bigint;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const vault = await findGuardVaultPda(params.owner, programAddress);

  return {
    programAddress,
    accounts: [
      { address: params.owner, role: AccountRole.WRITABLE_SIGNER },
      { address: vault, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      IX_DISCRIMINATORS.depositVault,
      u64Codec.encode(params.amountLamports),
    ),
  };
}

export async function buildWithdrawVaultInstruction(params: {
  owner: Address;
  amountLamports: bigint;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const vault = await findGuardVaultPda(params.owner, programAddress);

  return {
    programAddress,
    accounts: [
      { address: params.owner, role: AccountRole.WRITABLE_SIGNER },
      { address: vault, role: AccountRole.WRITABLE },
    ],
    data: concatBytes(
      IX_DISCRIMINATORS.withdrawVault,
      u64Codec.encode(params.amountLamports),
    ),
  };
}

export async function buildUpdatePolicyInstruction(params: {
  owner: Address;
  minTrustScore: number;
  dailyLimitLamports: bigint;
  isPaused: boolean;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const vault = await findGuardVaultPda(params.owner, programAddress);

  return {
    programAddress,
    accounts: [
      { address: params.owner, role: AccountRole.READONLY_SIGNER },
      { address: vault, role: AccountRole.WRITABLE },
    ],
    data: concatBytes(
      IX_DISCRIMINATORS.updatePolicy,
      u8Codec.encode(params.minTrustScore),
      u64Codec.encode(params.dailyLimitLamports),
      boolCodec.encode(params.isPaused),
    ),
  };
}

function encodeAttestationArgs(
  discriminator: Uint8Array,
  trustScore: number,
  verdict: AuditVerdict,
  flagsBitmask: number,
  evidenceHashHex: string,
): Uint8Array {
  return concatBytes(
    discriminator,
    u8Codec.encode(trustScore),
    u8Codec.encode(verdictToU8(verdict)),
    u32Codec.encode(flagsBitmask >>> 0),
    hexToBytes32(evidenceHashHex),
  );
}

export async function buildCreateAttestationInstruction(params: {
  attester: Address;
  mint: Address;
  trustScore: number;
  verdict: AuditVerdict;
  flagsBitmask: number;
  evidenceHashHex: string;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const attestation = await findTokenAttestationPda(params.mint, programAddress);

  return {
    programAddress,
    accounts: [
      { address: params.attester, role: AccountRole.WRITABLE_SIGNER },
      { address: params.mint, role: AccountRole.READONLY },
      { address: attestation, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data: encodeAttestationArgs(
      IX_DISCRIMINATORS.createAttestation,
      params.trustScore,
      params.verdict,
      params.flagsBitmask,
      params.evidenceHashHex,
    ),
  };
}

export async function buildUpdateAttestationInstruction(params: {
  attester: Address;
  mint: Address;
  trustScore: number;
  verdict: AuditVerdict;
  flagsBitmask: number;
  evidenceHashHex: string;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const attestation = await findTokenAttestationPda(params.mint, programAddress);

  return {
    programAddress,
    accounts: [
      { address: params.attester, role: AccountRole.READONLY_SIGNER },
      { address: params.mint, role: AccountRole.READONLY },
      { address: attestation, role: AccountRole.WRITABLE },
    ],
    data: encodeAttestationArgs(
      IX_DISCRIMINATORS.updateAttestation,
      params.trustScore,
      params.verdict,
      params.flagsBitmask,
      params.evidenceHashHex,
    ),
  };
}

export async function buildExecuteGuardedPayoutInstruction(params: {
  owner: Address;
  targetMint: Address;
  destination: Address;
  amountLamports: bigint;
  overrideBlock: boolean;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const [vault, attestation] = await Promise.all([
    findGuardVaultPda(params.owner, programAddress),
    findTokenAttestationPda(params.targetMint, programAddress),
  ]);

  return {
    programAddress,
    accounts: [
      { address: params.owner, role: AccountRole.READONLY_SIGNER },
      { address: vault, role: AccountRole.WRITABLE },
      { address: params.targetMint, role: AccountRole.READONLY },
      { address: attestation, role: AccountRole.READONLY },
      { address: params.destination, role: AccountRole.WRITABLE },
    ],
    data: concatBytes(
      IX_DISCRIMINATORS.executeGuardedPayout,
      u64Codec.encode(params.amountLamports),
      boolCodec.encode(params.overrideBlock),
    ),
  };
}
