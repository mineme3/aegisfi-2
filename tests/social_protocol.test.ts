import {
  appendTransactionMessageInstructions,
  assertIsTransactionWithBlockhashLifetime,
  createSolanaRpc,
  createSolanaRpcSubscriptions,
  createTransactionMessage,
  generateKeyPairSigner,
  getBase64EncodedWireTransaction,
  getSignatureFromTransaction,
  lamports,
  pipe,
  sendAndConfirmTransactionFactory,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signTransactionMessageWithSigners,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import { describe, expect, it } from "vitest";
import {
  ACCOUNT_DISCRIMINATORS_B58,
  buildCreateProjectPostInstruction,
  buildReactToPostInstruction,
  buildUpdateTrustScoreInstruction,
  decodeProjectPost,
  decodeUserReaction,
  findProjectPostPda,
  findUserReactionPda,
  getAegisProgramId,
} from "../src/lib/solana/aegis-program";

const RPC_URL = process.env.SOLANA_LOCAL_RPC_URL ?? "http://127.0.0.1:8899";
const WS_URL = process.env.SOLANA_LOCAL_WS_URL ?? "ws://127.0.0.1:8900";

const rpc = createSolanaRpc(RPC_URL);
const rpcSubscriptions = createSolanaRpcSubscriptions(WS_URL);
const sendAndConfirm = sendAndConfirmTransactionFactory({
  rpc,
  rpcSubscriptions,
});

async function sendInstructions(
  feePayer: TransactionSigner,
  instructions: Instruction[],
): Promise<string> {
  const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const signedTx = await signTransactionMessageWithSigners(message);
  assertIsTransactionWithBlockhashLifetime(signedTx);
  await sendAndConfirm(signedTx, { commitment: "confirmed" });
  return getSignatureFromTransaction(signedTx);
}

async function expectTxFailure(
  feePayer: TransactionSigner,
  instructions: Instruction[],
): Promise<string> {
  const { value: latestBlockhash } = await rpc.getLatestBlockhash().send();
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    (m) => setTransactionMessageFeePayerSigner(feePayer, m),
    (m) => setTransactionMessageLifetimeUsingBlockhash(latestBlockhash, m),
    (m) => appendTransactionMessageInstructions(instructions, m),
  );
  const signedTx = await signTransactionMessageWithSigners(message);
  const encoded = getBase64EncodedWireTransaction(signedTx);
  const sim = await rpc
    .simulateTransaction(encoded, { encoding: "base64" })
    .send();
  expect(sim.value.err).not.toBeNull();
  return (sim.value.logs ?? []).join("\n");
}

describe("aegis_protocol social feed (ProjectPost & UserReaction)", () => {
  it("supports create_project_post, react_to_post, duplicate reaction rejection, and update_trust_score", async () => {
    const author = await generateKeyPairSigner();
    const alice = await generateKeyPairSigner();
    const bob = await generateKeyPairSigner();
    const tokenMint = await generateKeyPairSigner();

    await Promise.all([
      rpc.requestAirdrop(author.address, lamports(2_000_000_000n)).send(),
      rpc.requestAirdrop(alice.address, lamports(1_000_000_000n)).send(),
      rpc.requestAirdrop(bob.address, lamports(1_000_000_000n)).send(),
    ]);
    await new Promise((r) => setTimeout(r, 1200));

    const postId = 1n;
    const metadataUri = "https://arweave.net/aegisfi-novadex-launch.json";

    // 1. Validation rejections on create_project_post
    const uriLogs = await expectTxFailure(author, [
      await buildCreateProjectPostInstruction({
        author: author.address,
        postId,
        tokenMint: tokenMint.address,
        metadataUri: "a".repeat(201),
        trustScore: 85,
      }),
    ]);
    expect(uriLogs).toContain("UriTooLong");

    const scoreLogs = await expectTxFailure(author, [
      await buildCreateProjectPostInstruction({
        author: author.address,
        postId,
        tokenMint: tokenMint.address,
        metadataUri,
        trustScore: 101,
      }),
    ]);
    expect(scoreLogs).toContain("InvalidTrustScore");

    // 2. Create project post
    await sendInstructions(author, [
      await buildCreateProjectPostInstruction({
        author: author.address,
        postId,
        tokenMint: tokenMint.address,
        metadataUri,
        trustScore: 88,
      }),
    ]);

    const postPda = await findProjectPostPda(author.address, postId);
    const postAcc = await rpc
      .getAccountInfo(postPda, { encoding: "base64" })
      .send();
    expect(postAcc.value).not.toBeNull();
    const post = decodeProjectPost(
      postPda,
      Uint8Array.from(Buffer.from(postAcc.value!.data[0], "base64")),
    );
    expect(post?.author).toBe(author.address);
    expect(post?.tokenMint).toBe(tokenMint.address);
    expect(post?.postId).toBe(1);
    expect(post?.metadataUri).toBe(metadataUri);
    expect(post?.trustScore).toBe(88);
    expect(post?.bullishVotes).toBe(0);
    expect(post?.rugFlags).toBe(0);
    expect(post?.createdAt).toBeGreaterThan(0);

    // 3. Invalid reaction rejected
    const badReactionLogs = await expectTxFailure(alice, [
      await buildReactToPostInstruction({
        reactor: alice.address,
        post: postPda,
        reactionType: 3,
      }),
    ]);
    expect(badReactionLogs).toContain("InvalidReaction");

    // 4. Alice votes Safe/Bullish (1) and Bob flags Rug/Warning (2)
    await sendInstructions(alice, [
      await buildReactToPostInstruction({
        reactor: alice.address,
        post: postPda,
        reactionType: 1,
      }),
    ]);
    await sendInstructions(bob, [
      await buildReactToPostInstruction({
        reactor: bob.address,
        post: postPda,
        reactionType: 2,
      }),
    ]);

    const reactionPda = await findUserReactionPda(postPda, alice.address);
    const reactionAcc = await rpc
      .getAccountInfo(reactionPda, { encoding: "base64" })
      .send();
    const decodedReaction = decodeUserReaction(
      reactionPda,
      Uint8Array.from(Buffer.from(reactionAcc.value!.data[0], "base64")),
    );
    expect(decodedReaction?.reactor).toBe(alice.address);
    expect(decodedReaction?.post).toBe(postPda);
    expect(decodedReaction?.reactionType).toBe(1);

    // 5. Duplicate reaction from Alice must fail (PDA already exists)
    const dupLogs = await expectTxFailure(alice, [
      await buildReactToPostInstruction({
        reactor: alice.address,
        post: postPda,
        reactionType: 2,
      }),
    ]);
    expect(dupLogs).toContain("already in use");

    // 6. Unauthorized non-author cannot update trust score
    const unauthUpdateLogs = await expectTxFailure(alice, [
      await buildUpdateTrustScoreInstruction({
        author: alice.address,
        post: postPda,
        newScore: 10,
      }),
    ]);
    expect(unauthUpdateLogs).toContain("has one constraint");

    // 7. Author updates trust score cleanly
    await sendInstructions(author, [
      await buildUpdateTrustScoreInstruction({
        author: author.address,
        post: postPda,
        newScore: 95,
      }),
    ]);

    const updatedPostAcc = await rpc
      .getAccountInfo(postPda, { encoding: "base64" })
      .send();
    const updatedPost = decodeProjectPost(
      postPda,
      Uint8Array.from(Buffer.from(updatedPostAcc.value!.data[0], "base64")),
    );
    expect(updatedPost?.trustScore).toBe(95);
    expect(updatedPost?.bullishVotes).toBe(1);
    expect(updatedPost?.rugFlags).toBe(1);

    // 8. Query ProjectPost accounts via getProgramAccounts memcmp
    const programId = getAegisProgramId();
    const feedAccounts = await rpc
      .getProgramAccounts(programId, {
        encoding: "base64",
        filters: [
          {
            memcmp: {
              offset: 0n,
              bytes: ACCOUNT_DISCRIMINATORS_B58.projectPost as never,
              encoding: "base58",
            },
          },
        ],
      })
      .send();
    expect(feedAccounts.length).toBeGreaterThanOrEqual(1);
  }, 45_000);
});
