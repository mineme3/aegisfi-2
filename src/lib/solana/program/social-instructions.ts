import { AccountRole, type Address, type Instruction } from "@solana/kit";
import {
  addressCodec,
  borshStringCodec,
  concatBytes,
  getAegisProgramId,
  IX_DISCRIMINATORS,
  SYSTEM_PROGRAM_ADDRESS,
  u8Codec,
  u64Codec,
} from "./idl";
import { findProjectPostPda, findUserReactionPda } from "./pdas";
import type { ReactionType } from "@/lib/types";

export async function buildCreateProjectPostInstruction(params: {
  author: Address;
  postId: number | bigint;
  tokenMint: Address;
  metadataUri: string;
  trustScore: number;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const post = await findProjectPostPda(
    params.author,
    params.postId,
    programAddress,
  );

  return {
    programAddress,
    accounts: [
      { address: params.author, role: AccountRole.WRITABLE_SIGNER },
      { address: post, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      IX_DISCRIMINATORS.createProjectPost,
      u64Codec.encode(BigInt(params.postId)),
      addressCodec.encode(params.tokenMint),
      borshStringCodec.encode(params.metadataUri),
      u8Codec.encode(params.trustScore),
    ),
  };
}

export async function buildReactToPostInstruction(params: {
  reactor: Address;
  post: Address;
  reactionType: ReactionType | number;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();
  const reaction = await findUserReactionPda(
    params.post,
    params.reactor,
    programAddress,
  );

  return {
    programAddress,
    accounts: [
      { address: params.reactor, role: AccountRole.WRITABLE_SIGNER },
      { address: params.post, role: AccountRole.WRITABLE },
      { address: reaction, role: AccountRole.WRITABLE },
      { address: SYSTEM_PROGRAM_ADDRESS, role: AccountRole.READONLY },
    ],
    data: concatBytes(
      IX_DISCRIMINATORS.reactToPost,
      u8Codec.encode(params.reactionType),
    ),
  };
}

export async function buildUpdateTrustScoreInstruction(params: {
  author: Address;
  post: Address;
  newScore: number;
  programId?: Address;
}): Promise<Instruction> {
  const programAddress = params.programId ?? getAegisProgramId();

  return {
    programAddress,
    accounts: [
      { address: params.author, role: AccountRole.READONLY_SIGNER },
      { address: params.post, role: AccountRole.WRITABLE },
    ],
    data: concatBytes(
      IX_DISCRIMINATORS.updateTrustScore,
      u8Codec.encode(params.newScore),
    ),
  };
}
