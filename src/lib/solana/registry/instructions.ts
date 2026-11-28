import { AccountRole, type Address, type Instruction } from "@solana/kit";
import {
  addressCodec,
  borshStringCodec,
  bytes32Codec,
  concatBytes,
  getRegistryProgramId,
  i64Codec,
  optionalI64Codec,
  REGISTRY_IX,
  SYSTEM_PROGRAM_ADDRESS,
  u8Codec,
  u16Codec,
  u32Codec,
  u64Codec,
} from "./idl";
import {
  findAttestationPda,
  findAttesterPda,
  findProjectDelegatePda,
  findProjectPda,
  findProjectReactionPda,
  findProtocolConfigPda,
} from "./pdas";

type ProgramArgs = { programId?: Address };

function instruction(
  programAddress: Address,
  accounts: Instruction["accounts"],
  data: Uint8Array,
): Instruction {
  return { programAddress, accounts, data };
}

// ---------------------------------------------------------------------------
// Protocol administration
// ---------------------------------------------------------------------------

export async function buildInitializeProtocolInstruction(
  params: { admin: Address; maxAttestationTtl?: number | bigint | null } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.WRITABLE_SIGNER },
      { address: config, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    concatBytes(
      REGISTRY_IX.initializeProtocol,
      optionalI64Codec.encode(
        params.maxAttestationTtl == null
          ? null
          : BigInt(params.maxAttestationTtl),
      ),
    ),
  );
}

export async function buildUpdateProtocolConfigInstruction(
  params: { admin: Address; maxAttestationTtl: number | bigint } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.WRITABLE },
    ],
    concatBytes(
      REGISTRY_IX.updateProtocolConfig,
      i64Codec.encode(BigInt(params.maxAttestationTtl)),
    ),
  );
}

export async function buildPauseProtocolInstruction(
  params: { admin: Address; reason: number } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.WRITABLE },
    ],
    concatBytes(REGISTRY_IX.pauseProtocol, u8Codec.encode(params.reason)),
  );
}

export async function buildResumeProtocolInstruction(
  params: { admin: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.WRITABLE },
    ],
    REGISTRY_IX.resumeProtocol,
  );
}

export async function buildTransferProtocolAdminInstruction(
  params: { admin: Address; newAdmin: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.WRITABLE },
    ],
    concatBytes(
      REGISTRY_IX.transferProtocolAdmin,
      addressCodec.encode(params.newAdmin),
    ),
  );
}

export async function buildAcceptProtocolAdminInstruction(
  params: { newAdmin: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);

  return instruction(
    programAddress,
    [
      { address: params.newAdmin, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.WRITABLE },
    ],
    REGISTRY_IX.acceptProtocolAdmin,
  );
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

export async function buildRegisterProjectInstruction(
  params: {
    authority: Address;
    mint: Address;
    name: string;
    symbol: string;
    metadataUri: string;
  } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const project = await findProjectPda(params.mint, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.authority, role: AccountRole.WRITABLE_SIGNER },
      { address: config, role: AccountRole.WRITABLE },
      { address: params.mint, role: AccountRole.READONLY },
      { address: project, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    concatBytes(
      REGISTRY_IX.registerProject,
      borshStringCodec.encode(params.name),
      borshStringCodec.encode(params.symbol),
      borshStringCodec.encode(params.metadataUri),
    ),
  );
}

export async function buildUpdateProjectMetadataInstruction(
  params: { authority: Address; mint: Address; metadataUri: string } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const project = await findProjectPda(params.mint, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.authority, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: project, role: AccountRole.WRITABLE },
    ],
    concatBytes(
      REGISTRY_IX.updateProjectMetadata,
      borshStringCodec.encode(params.metadataUri),
    ),
  );
}

export async function buildDelegateUpdateProjectMetadataInstruction(
  params: {
    wallet: Address;
    mint: Address;
    metadataUri: string;
  } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const project = await findProjectPda(params.mint, programAddress);
  const delegate = await findProjectDelegatePda(
    project,
    params.wallet,
    programAddress,
  );

  return instruction(
    programAddress,
    [
      { address: params.wallet, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: project, role: AccountRole.WRITABLE },
      { address: delegate, role: AccountRole.READONLY },
    ],
    concatBytes(
      REGISTRY_IX.delegateUpdateProjectMetadata,
      borshStringCodec.encode(params.metadataUri),
    ),
  );
}

export async function buildUpdateProjectStatusInstruction(
  params: { actor: Address; mint: Address; status: number } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const project = await findProjectPda(params.mint, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.actor, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: project, role: AccountRole.WRITABLE },
    ],
    concatBytes(REGISTRY_IX.updateProjectStatus, u8Codec.encode(params.status)),
  );
}

export async function buildTransferProjectAuthorityInstruction(
  params: { authority: Address; mint: Address; newAuthority: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const project = await findProjectPda(params.mint, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.authority, role: AccountRole.READONLY_SIGNER },
      { address: project, role: AccountRole.WRITABLE },
    ],
    concatBytes(
      REGISTRY_IX.transferProjectAuthority,
      addressCodec.encode(params.newAuthority),
    ),
  );
}

export async function buildAcceptProjectAuthorityInstruction(
  params: { newAuthority: Address; mint: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const project = await findProjectPda(params.mint, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.newAuthority, role: AccountRole.READONLY_SIGNER },
      { address: project, role: AccountRole.WRITABLE },
    ],
    REGISTRY_IX.acceptProjectAuthority,
  );
}

export async function buildCloseProjectInstruction(
  params: { authority: Address; mint: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const project = await findProjectPda(params.mint, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.authority, role: AccountRole.WRITABLE_SIGNER },
      { address: project, role: AccountRole.WRITABLE },
    ],
    REGISTRY_IX.closeProject,
  );
}

export async function buildRegisterProjectAuthorityInstruction(
  params: {
    authority: Address;
    mint: Address;
    wallet: Address;
    permissions: number;
  } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const project = await findProjectPda(params.mint, programAddress);
  const delegate = await findProjectDelegatePda(
    project,
    params.wallet,
    programAddress,
  );

  return instruction(
    programAddress,
    [
      { address: params.authority, role: AccountRole.WRITABLE_SIGNER },
      { address: project, role: AccountRole.READONLY },
      { address: delegate, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    concatBytes(
      REGISTRY_IX.registerProjectAuthority,
      addressCodec.encode(params.wallet),
      u8Codec.encode(params.permissions),
    ),
  );
}

export async function buildRevokeProjectAuthorityInstruction(
  params: { authority: Address; mint: Address; wallet: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const project = await findProjectPda(params.mint, programAddress);
  const delegate = await findProjectDelegatePda(
    project,
    params.wallet,
    programAddress,
  );

  return instruction(
    programAddress,
    [
      { address: params.authority, role: AccountRole.WRITABLE_SIGNER },
      { address: project, role: AccountRole.READONLY },
      { address: delegate, role: AccountRole.WRITABLE },
    ],
    REGISTRY_IX.revokeProjectAuthority,
  );
}

// ---------------------------------------------------------------------------
// Community reactions
// ---------------------------------------------------------------------------

export async function buildSubmitReactionInstruction(
  params: { voter: Address; mint: Address; kind: number } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const project = await findProjectPda(params.mint, programAddress);
  const reaction = await findProjectReactionPda(
    project,
    params.voter,
    programAddress,
  );

  return instruction(
    programAddress,
    [
      { address: params.voter, role: AccountRole.WRITABLE_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: project, role: AccountRole.WRITABLE },
      { address: reaction, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    concatBytes(REGISTRY_IX.submitReaction, u8Codec.encode(params.kind)),
  );
}

export async function buildUpdateReactionInstruction(
  params: { voter: Address; mint: Address; kind: number } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const project = await findProjectPda(params.mint, programAddress);
  const reaction = await findProjectReactionPda(
    project,
    params.voter,
    programAddress,
  );

  return instruction(
    programAddress,
    [
      { address: params.voter, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: project, role: AccountRole.WRITABLE },
      { address: reaction, role: AccountRole.WRITABLE },
    ],
    concatBytes(REGISTRY_IX.updateReaction, u8Codec.encode(params.kind)),
  );
}

// ---------------------------------------------------------------------------
// Attester registry
// ---------------------------------------------------------------------------

export async function buildRegisterAttesterInstruction(
  params: { admin: Address; wallet: Address; categories: number } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const attester = await findAttesterPda(params.wallet, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.WRITABLE_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: attester, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    concatBytes(
      REGISTRY_IX.registerAttester,
      addressCodec.encode(params.wallet),
      u16Codec.encode(params.categories),
    ),
  );
}

export async function buildUpdateAttesterInstruction(
  params: {
    admin: Address;
    wallet: Address;
    categories: number;
    active: boolean;
  } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const attester = await findAttesterPda(params.wallet, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: attester, role: AccountRole.WRITABLE },
    ],
    concatBytes(
      REGISTRY_IX.updateAttester,
      u16Codec.encode(params.categories),
      u8Codec.encode(params.active ? 1 : 0),
    ),
  );
}

export async function buildRevokeAttesterInstruction(
  params: { admin: Address; wallet: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const attester = await findAttesterPda(params.wallet, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: attester, role: AccountRole.WRITABLE },
    ],
    REGISTRY_IX.revokeAttester,
  );
}

export async function buildRotateAttesterInstruction(
  params: { admin: Address; previousWallet: Address; newWallet: Address } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const previous = await findAttesterPda(params.previousWallet, programAddress);
  const next = await findAttesterPda(params.newWallet, programAddress);

  return instruction(
    programAddress,
    [
      { address: params.admin, role: AccountRole.WRITABLE_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: previous, role: AccountRole.WRITABLE },
      { address: next, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    concatBytes(
      REGISTRY_IX.rotateAttester,
      addressCodec.encode(params.newWallet),
    ),
  );
}

// ---------------------------------------------------------------------------
// Attestations
// ---------------------------------------------------------------------------

export async function buildSubmitAttestationInstruction(
  params: {
    attester: Address;
    mint: Address;
    assessmentHash: Uint8Array | readonly number[];
    category: number;
    riskLevel: number;
    confidence: number;
    expiresAt: number | bigint;
    seq: number | bigint;
  } & ProgramArgs,
): Promise<Instruction> {
  if (params.assessmentHash.length !== 32) {
    throw new Error("assessmentHash must be exactly 32 bytes");
  }

  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const project = await findProjectPda(params.mint, programAddress);
  const attesterRecord = await findAttesterPda(
    params.attester,
    programAddress,
  );
  const attestation = await findAttestationPda(
    project,
    params.attester,
    params.seq,
    programAddress,
  );

  return instruction(
    programAddress,
    [
      { address: params.attester, role: AccountRole.WRITABLE_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: project, role: AccountRole.WRITABLE },
      { address: attesterRecord, role: AccountRole.WRITABLE },
      { address: attestation, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    concatBytes(
      REGISTRY_IX.submitAttestation,
      bytes32Codec.encode(Array.from(params.assessmentHash)),
      u8Codec.encode(params.category),
      u8Codec.encode(params.riskLevel),
      u8Codec.encode(params.confidence),
      i64Codec.encode(BigInt(params.expiresAt)),
    ),
  );
}

export async function buildRevokeAttestationInstruction(
  params: {
    signer: Address;
    mint: Address;
    attester: Address;
    seq: number | bigint;
  } & ProgramArgs,
): Promise<Instruction> {
  const programAddress = params.programId ?? getRegistryProgramId();
  const config = await findProtocolConfigPda(programAddress);
  const project = await findProjectPda(params.mint, programAddress);
  const attestation = await findAttestationPda(
    project,
    params.attester,
    params.seq,
    programAddress,
  );

  return instruction(
    programAddress,
    [
      { address: params.signer, role: AccountRole.READONLY_SIGNER },
      { address: config, role: AccountRole.READONLY },
      { address: project, role: AccountRole.READONLY },
      { address: attestation, role: AccountRole.WRITABLE },
    ],
    REGISTRY_IX.revokeAttestation,
  );
}

export { u32Codec, u64Codec };
