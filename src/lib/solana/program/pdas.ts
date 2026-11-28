import {
  getAddressEncoder,
  getProgramDerivedAddress,
  type Address,
} from "@solana/kit";
import { getAegisProgramId, u64Codec } from "./idl";

const textEncoder = new TextEncoder();
const addressEncoder = getAddressEncoder();

const GUARD_VAULT_SEED = textEncoder.encode("guard_vault");
const ATTESTATION_SEED = textEncoder.encode("attestation");
const PROJECT_POST_SEED = textEncoder.encode("project_post");
const REACTION_SEED = textEncoder.encode("reaction");

export async function findGuardVaultPda(
  owner: Address,
  programId: Address = getAegisProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [GUARD_VAULT_SEED, addressEncoder.encode(owner)],
  });
  return pda;
}

export async function findTokenAttestationPda(
  mint: Address,
  programId: Address = getAegisProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [ATTESTATION_SEED, addressEncoder.encode(mint)],
  });
  return pda;
}

export async function findProjectPostPda(
  author: Address,
  postId: number | bigint,
  programId: Address = getAegisProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [
      PROJECT_POST_SEED,
      addressEncoder.encode(author),
      u64Codec.encode(BigInt(postId)),
    ],
  });
  return pda;
}

export async function findUserReactionPda(
  post: Address,
  reactor: Address,
  programId: Address = getAegisProgramId(),
): Promise<Address> {
  const [pda] = await getProgramDerivedAddress({
    programAddress: programId,
    seeds: [
      REACTION_SEED,
      addressEncoder.encode(post),
      addressEncoder.encode(reactor),
    ],
  });
  return pda;
}
