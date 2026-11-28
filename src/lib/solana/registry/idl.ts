import {
  addCodecSizePrefix,
  address,
  getAddressCodec,
  getArrayCodec,
  getBase58Decoder,
  getBooleanCodec,
  getI64Codec,
  getOptionCodec,
  getU16Codec,
  getU32Codec,
  getU64Codec,
  getU8Codec,
  getUtf8Codec,
  type Address,
  type ReadonlyUint8Array,
} from "@solana/kit";
import idl from "./aegis_registry.idl.json";

export const DEFAULT_REGISTRY_PROGRAM_ID = idl.address as Address;

export function getRegistryProgramId(): Address {
  const configured = process.env.NEXT_PUBLIC_AEGIS_REGISTRY_PROGRAM_ID?.trim();
  return configured ? address(configured) : DEFAULT_REGISTRY_PROGRAM_ID;
}

export const SYSTEM_PROGRAM_ADDRESS =
  "11111111111111111111111111111111" as Address;

function instructionDiscriminator(name: string): Uint8Array {
  const entry = idl.instructions.find((ix) => ix.name === name);
  if (!entry) throw new Error(`Missing registry instruction "${name}"`);
  return Uint8Array.from(entry.discriminator);
}

function accountDiscriminator(name: string): Uint8Array {
  const entry = idl.accounts.find((acc) => acc.name === name);
  if (!entry) throw new Error(`Missing registry account "${name}"`);
  return Uint8Array.from(entry.discriminator);
}

export const REGISTRY_IX = {
  initializeProtocol: instructionDiscriminator("initialize_protocol"),
  updateProtocolConfig: instructionDiscriminator("update_protocol_config"),
  pauseProtocol: instructionDiscriminator("pause_protocol"),
  resumeProtocol: instructionDiscriminator("resume_protocol"),
  transferProtocolAdmin: instructionDiscriminator("transfer_protocol_admin"),
  acceptProtocolAdmin: instructionDiscriminator("accept_protocol_admin"),
  registerProject: instructionDiscriminator("register_project"),
  updateProjectMetadata: instructionDiscriminator("update_project_metadata"),
  delegateUpdateProjectMetadata: instructionDiscriminator(
    "delegate_update_project_metadata",
  ),
  updateProjectStatus: instructionDiscriminator("update_project_status"),
  transferProjectAuthority: instructionDiscriminator(
    "transfer_project_authority",
  ),
  acceptProjectAuthority: instructionDiscriminator("accept_project_authority"),
  closeProject: instructionDiscriminator("close_project"),
  registerProjectAuthority: instructionDiscriminator(
    "register_project_authority",
  ),
  revokeProjectAuthority: instructionDiscriminator("revoke_project_authority"),
  submitReaction: instructionDiscriminator("submit_reaction"),
  updateReaction: instructionDiscriminator("update_reaction"),
  registerAttester: instructionDiscriminator("register_attester"),
  updateAttester: instructionDiscriminator("update_attester"),
  revokeAttester: instructionDiscriminator("revoke_attester"),
  rotateAttester: instructionDiscriminator("rotate_attester"),
  submitAttestation: instructionDiscriminator("submit_attestation"),
  revokeAttestation: instructionDiscriminator("revoke_attestation"),
} as const;

export const REGISTRY_ACCOUNT_DISCRIMINATORS = {
  protocolConfig: accountDiscriminator("ProtocolConfig"),
  project: accountDiscriminator("Project"),
  projectDelegate: accountDiscriminator("ProjectDelegate"),
  projectReaction: accountDiscriminator("ProjectReaction"),
  attester: accountDiscriminator("Attester"),
  attestation: accountDiscriminator("Attestation"),
} as const;

export const REGISTRY_ACCOUNT_DISCRIMINATORS_B58 = Object.fromEntries(
  Object.entries(REGISTRY_ACCOUNT_DISCRIMINATORS).map(([key, value]) => [
    key,
    getBase58Decoder().decode(value),
  ]),
) as Record<keyof typeof REGISTRY_ACCOUNT_DISCRIMINATORS, string>;

export const addressCodec = getAddressCodec();
export const u8Codec = getU8Codec();
export const u16Codec = getU16Codec();
export const u32Codec = getU32Codec();
export const u64Codec = getU64Codec();
export const i64Codec = getI64Codec();
export const boolCodec = getBooleanCodec();
export const bytes32Codec = getArrayCodec(u8Codec, { size: 32 });
export const bytes64Codec = getArrayCodec(u8Codec, { size: 64 });
export const optionalAddressCodec = getOptionCodec(addressCodec);
export const optionalI64Codec = getOptionCodec(i64Codec);
export const borshStringCodec = addCodecSizePrefix(getUtf8Codec(), getU32Codec());

export function concatBytes(...chunks: ReadonlyUint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

export function hasDiscriminator(
  data: Uint8Array,
  discriminator: Uint8Array,
): boolean {
  if (data.length < discriminator.length) return false;
  for (let i = 0; i < discriminator.length; i++) {
    if (data[i] !== discriminator[i]) return false;
  }
  return true;
}

export const PROJECT_STATUSES = ["Active", "Suspended", "Closed"] as const;
export const REACTION_KINDS = ["Safe", "Rug", "Neutral"] as const;
export const RISK_LEVELS = [
  "Low",
  "Moderate",
  "High",
  "Critical",
  "Unknown",
] as const;
export const ASSESSMENT_CATEGORIES = [
  "Contract",
  "Liquidity",
  "HolderConcentration",
  "Authority",
  "Metadata",
  "Transparency",
  "SocialEngineering",
  "SuspiciousActivity",
  "Composite",
] as const;

export const PERMISSION_UPDATE_METADATA = 1 << 0;

export const ASSESSMENT_CATEGORY_BITS = Object.fromEntries(
  ASSESSMENT_CATEGORIES.map((name, index) => [name, 1 << index]),
) as Record<(typeof ASSESSMENT_CATEGORIES)[number], number>;
