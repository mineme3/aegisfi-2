import { getStructCodec, type Address } from "@solana/kit";
import {
  ASSESSMENT_CATEGORIES,
  addressCodec,
  boolCodec,
  borshStringCodec,
  bytes32Codec,
  bytes64Codec,
  hasDiscriminator,
  i64Codec,
  optionalAddressCodec,
  PROJECT_STATUSES,
  REACTION_KINDS,
  REGISTRY_ACCOUNT_DISCRIMINATORS,
  RISK_LEVELS,
  u8Codec,
  u16Codec,
  u32Codec,
  u64Codec,
} from "./idl";

const protocolConfigCodec = getStructCodec([
  ["admin", addressCodec],
  ["pendingAdmin", optionalAddressCodec],
  ["paused", boolCodec],
  ["pauseReason", u8Codec],
  ["maxAttestationTtl", i64Codec],
  ["protocolVersion", u16Codec],
  ["totalProjects", u64Codec],
  ["totalAttestations", u64Codec],
  ["bump", u8Codec],
  ["_reserved", bytes64Codec],
]);

const projectCodec = getStructCodec([
  ["authority", addressCodec],
  ["pendingAuthority", optionalAddressCodec],
  ["mint", addressCodec],
  ["name", borshStringCodec],
  ["symbol", borshStringCodec],
  ["metadataUri", borshStringCodec],
  ["status", u8Codec],
  ["createdAt", i64Codec],
  ["updatedAt", i64Codec],
  ["updateCount", u32Codec],
  ["version", u16Codec],
  ["safeReactions", u64Codec],
  ["rugReactions", u64Codec],
  ["neutralReactions", u64Codec],
  ["attestationCount", u32Codec],
  ["currentAttestation", optionalAddressCodec],
  ["bump", u8Codec],
  ["_reserved", bytes32Codec],
]);

const projectDelegateCodec = getStructCodec([
  ["project", addressCodec],
  ["wallet", addressCodec],
  ["permissions", u8Codec],
  ["grantedAt", i64Codec],
  ["bump", u8Codec],
]);

const projectReactionCodec = getStructCodec([
  ["project", addressCodec],
  ["voter", addressCodec],
  ["kind", u8Codec],
  ["weight", u16Codec],
  ["createdAt", i64Codec],
  ["updatedAt", i64Codec],
  ["bump", u8Codec],
]);

const attesterCodec = getStructCodec([
  ["wallet", addressCodec],
  ["categories", u16Codec],
  ["active", boolCodec],
  ["registeredAt", i64Codec],
  ["revokedAt", i64Codec],
  ["attestationCount", u64Codec],
  ["bump", u8Codec],
]);

const attestationCodec = getStructCodec([
  ["project", addressCodec],
  ["attester", addressCodec],
  ["assessmentHash", bytes32Codec],
  ["category", u8Codec],
  ["riskLevel", u8Codec],
  ["confidence", u8Codec],
  ["issuedAt", i64Codec],
  ["expiresAt", i64Codec],
  ["revoked", boolCodec],
  ["revokedAt", i64Codec],
  ["seq", u64Codec],
  ["version", u16Codec],
  ["bump", u8Codec],
  ["_reserved", bytes32Codec],
]);

function sliceAccountData(data: Uint8Array): Uint8Array {
  return data.subarray(8);
}

/** Normalizes `@solana/kit` option codec output to `T | null`. */
function unwrapOption(value: unknown): unknown {
  if (value && typeof value === "object" && "__option" in value) {
    const option = value as { __option: string; value?: unknown };
    return option.__option === "Some" ? option.value : null;
  }
  return value;
}

export function decodeProtocolConfig(
  address: Address,
  data: Uint8Array,
): Record<string, unknown> | null {
  if (!hasDiscriminator(data, REGISTRY_ACCOUNT_DISCRIMINATORS.protocolConfig)) {
    return null;
  }
  const decoded = protocolConfigCodec.decode(sliceAccountData(data)) as Record<
    string,
    unknown
  >;
  return { address, ...decoded, pendingAdmin: unwrapOption(decoded.pendingAdmin) };
}

export function decodeProject(
  address: Address,
  data: Uint8Array,
): Record<string, unknown> | null {
  if (!hasDiscriminator(data, REGISTRY_ACCOUNT_DISCRIMINATORS.project)) {
    return null;
  }
  const decoded = projectCodec.decode(sliceAccountData(data)) as Record<
    string,
    unknown
  >;
  return {
    address,
    ...decoded,
    pendingAuthority: unwrapOption(decoded.pendingAuthority),
    currentAttestation: unwrapOption(decoded.currentAttestation),
    statusName: PROJECT_STATUSES[decoded.status as number] ?? "Unknown",
  };
}

export function decodeProjectDelegate(
  address: Address,
  data: Uint8Array,
): Record<string, unknown> | null {
  if (!hasDiscriminator(data, REGISTRY_ACCOUNT_DISCRIMINATORS.projectDelegate)) {
    return null;
  }
  return {
    address,
    ...(projectDelegateCodec.decode(sliceAccountData(data)) as Record<
      string,
      unknown
    >),
  };
}

export function decodeProjectReaction(
  address: Address,
  data: Uint8Array,
): Record<string, unknown> | null {
  if (!hasDiscriminator(data, REGISTRY_ACCOUNT_DISCRIMINATORS.projectReaction)) {
    return null;
  }
  const decoded = projectReactionCodec.decode(sliceAccountData(data)) as Record<
    string,
    unknown
  >;
  return {
    address,
    ...decoded,
    kindName: REACTION_KINDS[decoded.kind as number] ?? "Unknown",
  };
}

export function decodeAttester(
  address: Address,
  data: Uint8Array,
): Record<string, unknown> | null {
  if (!hasDiscriminator(data, REGISTRY_ACCOUNT_DISCRIMINATORS.attester)) {
    return null;
  }
  return {
    address,
    ...(attesterCodec.decode(sliceAccountData(data)) as Record<string, unknown>),
  };
}

export function decodeAttestation(
  address: Address,
  data: Uint8Array,
): Record<string, unknown> | null {
  if (!hasDiscriminator(data, REGISTRY_ACCOUNT_DISCRIMINATORS.attestation)) {
    return null;
  }
  const decoded = attestationCodec.decode(sliceAccountData(data)) as Record<
    string,
    unknown
  >;
  const now = Math.floor(Date.now() / 1000);
  const expiresAt = Number(decoded.expiresAt as bigint);
  return {
    address,
    ...decoded,
    categoryName:
      ASSESSMENT_CATEGORIES[decoded.category as number] ?? "Unknown",
    riskLevelName: RISK_LEVELS[decoded.riskLevel as number] ?? "Unknown",
    isExpired: expiresAt <= now,
    isValid: !decoded.revoked && expiresAt > now,
  };
}

export function decodeAttesterCategoryList(categories: number): string[] {
  return ASSESSMENT_CATEGORIES.filter((_, index) => (categories & (1 << index)) !== 0);
}
