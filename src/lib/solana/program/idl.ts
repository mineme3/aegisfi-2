import {
  addCodecSizePrefix,
  address,
  getAddressCodec,
  getArrayCodec,
  getBase58Decoder,
  getBooleanCodec,
  getI64Codec,
  getStructCodec,
  getU8Codec,
  getU32Codec,
  getU64Codec,
  getUtf8Codec,
  type Address,
  type ReadonlyUint8Array,
} from "@solana/kit";
import idl from "./aegis_protocol.idl.json";
import type { AuditVerdict } from "@/lib/types";

export const DEFAULT_AEGIS_PROGRAM_ID = idl.address as Address;

export const SYSTEM_PROGRAM_ADDRESS =
  "11111111111111111111111111111111" as Address;

export function getAegisProgramId(): Address {
  const configured = process.env.NEXT_PUBLIC_AEGIS_PROGRAM_ID?.trim();
  if (configured) {
    return address(configured);
  }
  return DEFAULT_AEGIS_PROGRAM_ID;
}

function findInstructionDiscriminator(name: string): Uint8Array {
  const entry = idl.instructions.find((ix) => ix.name === name);
  if (!entry) {
    throw new Error(`Missing instruction "${name}" in Aegis IDL`);
  }
  return Uint8Array.from(entry.discriminator);
}

function findAccountDiscriminator(name: string): Uint8Array {
  const entry = idl.accounts.find((acc) => acc.name === name);
  if (!entry) {
    throw new Error(`Missing account "${name}" in Aegis IDL`);
  }
  return Uint8Array.from(entry.discriminator);
}

export const IX_DISCRIMINATORS = {
  createProjectPost: findInstructionDiscriminator("create_project_post"),
  reactToPost: findInstructionDiscriminator("react_to_post"),
  updateTrustScore: findInstructionDiscriminator("update_trust_score"),
  initializeVault: findInstructionDiscriminator("initialize_vault"),
  depositVault: findInstructionDiscriminator("deposit_vault"),
  withdrawVault: findInstructionDiscriminator("withdraw_vault"),
  updatePolicy: findInstructionDiscriminator("update_policy"),
  createAttestation: findInstructionDiscriminator("create_attestation"),
  updateAttestation: findInstructionDiscriminator("update_attestation"),
  executeGuardedPayout: findInstructionDiscriminator("execute_guarded_payout"),
} as const;

export const ACCOUNT_DISCRIMINATORS = {
  projectPost: findAccountDiscriminator("ProjectPost"),
  userReaction: findAccountDiscriminator("UserReaction"),
  guardVault: findAccountDiscriminator("GuardVault"),
  tokenAttestation: findAccountDiscriminator("TokenAttestation"),
} as const;

const base58Decoder = getBase58Decoder();

export const ACCOUNT_DISCRIMINATORS_B58 = {
  projectPost: base58Decoder.decode(ACCOUNT_DISCRIMINATORS.projectPost),
  userReaction: base58Decoder.decode(ACCOUNT_DISCRIMINATORS.userReaction),
  tokenAttestation: base58Decoder.decode(ACCOUNT_DISCRIMINATORS.tokenAttestation),
} as const;

export const borshStringCodec = addCodecSizePrefix(getUtf8Codec(), getU32Codec());
export const addressCodec = getAddressCodec();
export const u8Codec = getU8Codec();
export const u32Codec = getU32Codec();
export const u64Codec = getU64Codec();
export const i64Codec = getI64Codec();
export const boolCodec = getBooleanCodec();
export const bytes32Codec = getArrayCodec(u8Codec, { size: 32 });

export { getStructCodec };

export function concatBytes(...chunks: ReadonlyUint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

export function hasDiscriminator(data: Uint8Array, disc: Uint8Array): boolean {
  if (data.length < disc.length) return false;
  for (let i = 0; i < disc.length; i++) {
    if (data[i] !== disc[i]) return false;
  }
  return true;
}

export function verdictToU8(verdict: AuditVerdict): number {
  if (verdict === "SAFE") return 0;
  if (verdict === "CAUTION") return 1;
  return 2;
}

export function u8ToVerdict(val: number): AuditVerdict {
  if (val === 0) return "SAFE";
  if (val === 1) return "CAUTION";
  return "BLOCK";
}
