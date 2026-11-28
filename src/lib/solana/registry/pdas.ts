import {
  getAddressEncoder,
  getProgramDerivedAddress,
  type Address,
} from "@solana/kit";
import { getRegistryProgramId, u64Codec } from "./idl";

const textEncoder = new TextEncoder();
const addressEncoder = getAddressEncoder();

const PROTOCOL_SEED = textEncoder.encode("protocol");
const PROJECT_SEED = textEncoder.encode("project");
const PROJECT_DELEGATE_SEED = textEncoder.encode("project_delegate");
const REACTION_SEED = textEncoder.encode("reaction");
const ATTESTER_SEED = textEncoder.encode("attester");
const ATTESTATION_SEED = textEncoder.encode("attestation");

export async function findProtocolConfigPda(
  programId: Address = getRegistryProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [PROTOCOL_SEED],
  });
  return pda;
}

export async function findProjectPda(
  mint: Address,
  programId: Address = getRegistryProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [PROJECT_SEED, addressEncoder.encode(mint)],
  });
  return pda;
}

export async function findProjectDelegatePda(
  project: Address,
  wallet: Address,
  programId: Address = getRegistryProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [
      PROJECT_DELEGATE_SEED,
      addressEncoder.encode(project),
      addressEncoder.encode(wallet),
    ],
  });
  return pda;
}

export async function findProjectReactionPda(
  project: Address,
  voter: Address,
  programId: Address = getRegistryProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [
      REACTION_SEED,
      addressEncoder.encode(project),
      addressEncoder.encode(voter),
    ],
  });
  return pda;
}

export async function findAttesterPda(
  wallet: Address,
  programId: Address = getRegistryProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [ATTESTER_SEED, addressEncoder.encode(wallet)],
  });
  return pda;
}

export async function findAttestationPda(
  project: Address,
  attester: Address,
  seq: number | bigint,
  programId: Address = getRegistryProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [
      ATTESTATION_SEED,
      addressEncoder.encode(project),
      addressEncoder.encode(attester),
      u64Codec.encode(BigInt(seq)),
    ],
  });
  return pda;
}
