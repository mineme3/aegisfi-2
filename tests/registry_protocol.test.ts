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
  type Address,
  type Instruction,
  type TransactionSigner,
} from "@solana/kit";
import {
  TOKEN_PROGRAM_ADDRESS,
  getInitializeAccountInstruction,
  getInitializeMint2Instruction,
  getMintSize,
} from "@solana-program/token";
import { getCreateAccountInstruction } from "@solana-program/system";
import { describe, expect, it } from "vitest";
import {
  ASSESSMENT_CATEGORY_BITS,
  PERMISSION_UPDATE_METADATA,
  buildAcceptProjectAuthorityInstruction,
  buildAcceptProtocolAdminInstruction,
  buildCloseProjectInstruction,
  buildDelegateUpdateProjectMetadataInstruction,
  buildInitializeProtocolInstruction,
  buildPauseProtocolInstruction,
  buildRegisterAttesterInstruction,
  buildRegisterProjectAuthorityInstruction,
  buildRegisterProjectInstruction,
  buildResumeProtocolInstruction,
  buildRevokeAttestationInstruction,
  buildRevokeProjectAuthorityInstruction,
  buildSubmitAttestationInstruction,
  buildSubmitReactionInstruction,
  buildTransferProjectAuthorityInstruction,
  buildTransferProtocolAdminInstruction,
  buildUpdateProjectMetadataInstruction,
  buildUpdateProjectStatusInstruction,
  buildUpdateReactionInstruction,
  decodeAttestation,
  decodeAttester,
  decodeProject,
  decodeProjectReaction,
  decodeProtocolConfig,
  findAttestationPda,
  findAttesterPda,
  findProjectPda,
  findProjectReactionPda,
  findProtocolConfigPda,
} from "../src/lib/solana/registry";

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
    .simulateTransaction(encoded, { encoding: "base64", sigVerify: false })
    .send();
  expect(sim.value.err).not.toBeNull();
  return (sim.value.logs ?? []).join("\n");
}

async function getAccountData(address: Address): Promise<Uint8Array | null> {
  const { value } = await rpc
    .getAccountInfo(address, { encoding: "base64" })
    .send();
  if (!value) return null;
  return Uint8Array.from(Buffer.from(value.data[0], "base64"));
}

async function getDecodedProject(mint: Address) {
  const project = await findProjectPda(mint);
  const data = await getAccountData(project);
  expect(data).not.toBeNull();
  return decodeProject(project, data!) as any;
}

function sha256Bytes(label: string): Uint8Array {
  // Deterministic 32-byte commitment for test purposes.
  const out = new Uint8Array(32);
  const encoded = new TextEncoder().encode(label);
  for (let i = 0; i < 32; i += 1) out[i] = encoded[i % encoded.length] ^ i;
  return out;
}

describe("aegis_registry security intelligence protocol", () => {
  it("enforces the full lifecycle: admin, projects, delegates, reactions, attesters, attestations, pause, and transfers", async () => {
    const admin = await generateKeyPairSigner();
    const nextAdmin = await generateKeyPairSigner();
    const authority = await generateKeyPairSigner();
    const nextAuthority = await generateKeyPairSigner();
    const delegate = await generateKeyPairSigner();
    const attester = await generateKeyPairSigner();
    const voter = await generateKeyPairSigner();
    const attacker = await generateKeyPairSigner();
    const mint = await generateKeyPairSigner();

    await Promise.all(
      [admin, nextAdmin, authority, nextAuthority, delegate, attester, voter, attacker].map(
        (signer) =>
          rpc.requestAirdrop(signer.address, lamports(5_000_000_000n)).send(),
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 1_500));

    // 1. Create a real SPL mint so the registry's ownership check passes.
    const rent = await rpc
      .getMinimumBalanceForRentExemption(BigInt(getMintSize()))
      .send();
    await sendInstructions(authority, [
      getCreateAccountInstruction({
        payer: authority,
        newAccount: mint,
        lamports: rent,
        space: BigInt(getMintSize()),
        programAddress: TOKEN_PROGRAM_ADDRESS,
      }),
      getInitializeMint2Instruction({
        mint: mint.address,
        decimals: 6,
        mintAuthority: authority.address,
        freezeAuthority: null,
      }),
    ]);

    // 2. Protocol initialization.
    const configPda = await findProtocolConfigPda();
    await sendInstructions(admin, [
      await buildInitializeProtocolInstruction({
        admin: admin.address,
        maxAttestationTtl: 7 * 86_400,
      }),
    ]);

    const configData = await getAccountData(configPda);
    const config = decodeProtocolConfig(configPda, configData!) as any;
    expect(config.admin).toBe(admin.address);
    expect(config.paused).toBe(false);
    expect(Number(config.totalProjects)).toBe(0);

    // Duplicate initialization must fail.
    await expectTxFailure(admin, [
      await buildInitializeProtocolInstruction({
        admin: admin.address,
        maxAttestationTtl: null,
      }),
    ]);

    // 2b. A token account is not a mint: the InterfaceAccount validation must
    // reject it even though it is owned by the SPL Token program.
    const tokenAccount = await generateKeyPairSigner();
    await sendInstructions(authority, [
      getCreateAccountInstruction({
        payer: authority,
        newAccount: tokenAccount,
        lamports: await rpc
          .getMinimumBalanceForRentExemption(165n)
          .send(),
        space: 165n,
        programAddress: TOKEN_PROGRAM_ADDRESS,
      }),
      getInitializeAccountInstruction({
        account: tokenAccount.address,
        mint: mint.address,
        owner: authority.address,
      }),
    ]);
    await expectTxFailure(authority, [
      await buildRegisterProjectInstruction({
        authority: authority.address,
        mint: tokenAccount.address,
        name: "Not A Mint",
        symbol: "NA",
        metadataUri: "https://aegis.test/not-a-mint.json",
      }),
    ]);

    // 3. Project registration and duplicate protection.
    await sendInstructions(authority, [
      await buildRegisterProjectInstruction({
        authority: authority.address,
        mint: mint.address,
        name: "Aegis Test Token",
        symbol: "AEGIS",
        metadataUri: "https://aegis.test/token.json",
      }),
    ]);

    let project = await getDecodedProject(mint.address);
    expect(project.authority).toBe(authority.address);
    expect(project.statusName).toBe("Active");
    expect(project.name).toBe("Aegis Test Token");
    expect(Number(project.updateCount)).toBe(0);

    await expectTxFailure(authority, [
      await buildRegisterProjectInstruction({
        authority: authority.address,
        mint: mint.address,
        name: "Duplicate",
        symbol: "DUP",
        metadataUri: "https://aegis.test/duplicate.json",
      }),
    ]);

    // 4. Metadata authorization.
    await expectTxFailure(attacker, [
      await buildUpdateProjectMetadataInstruction({
        authority: attacker.address,
        mint: mint.address,
        metadataUri: "https://attacker.test/meta.json",
      }),
    ]);

    await sendInstructions(authority, [
      await buildUpdateProjectMetadataInstruction({
        authority: authority.address,
        mint: mint.address,
        metadataUri: "ipfs://bafy-aegis-test",
      }),
    ]);
    project = await getDecodedProject(mint.address);
    expect(project.metadataUri).toBe("ipfs://bafy-aegis-test");
    expect(Number(project.updateCount)).toBe(1);

    // 5. Delegated metadata authority is scoped and revocable.
    await sendInstructions(authority, [
      await buildRegisterProjectAuthorityInstruction({
        authority: authority.address,
        mint: mint.address,
        wallet: delegate.address,
        permissions: PERMISSION_UPDATE_METADATA,
      }),
    ]);
    await sendInstructions(delegate, [
      await buildDelegateUpdateProjectMetadataInstruction({
        wallet: delegate.address,
        mint: mint.address,
        metadataUri: "ar://delegate-metadata",
      }),
    ]);
    project = await getDecodedProject(mint.address);
    expect(project.metadataUri).toBe("ar://delegate-metadata");

    await sendInstructions(authority, [
      await buildRevokeProjectAuthorityInstruction({
        authority: authority.address,
        mint: mint.address,
        wallet: delegate.address,
      }),
    ]);
    await expectTxFailure(delegate, [
      await buildDelegateUpdateProjectMetadataInstruction({
        wallet: delegate.address,
        mint: mint.address,
        metadataUri: "ar://after-revoke",
      }),
    ]);

    // 6. Community reactions: one vote per wallet, mutable but not additive.
    await sendInstructions(voter, [
      await buildSubmitReactionInstruction({
        voter: voter.address,
        mint: mint.address,
        kind: 0, // Safe
      }),
    ]);
    project = await getDecodedProject(mint.address);
    expect(Number(project.safeReactions)).toBe(1);
    expect(Number(project.rugReactions)).toBe(0);

    const reactionPda = await findProjectReactionPda(
      await findProjectPda(mint.address),
      voter.address,
    );
    const reaction = decodeProjectReaction(
      reactionPda,
      (await getAccountData(reactionPda))!,
    ) as any;
    expect(reaction.kindName).toBe("Safe");

    await expectTxFailure(voter, [
      await buildSubmitReactionInstruction({
        voter: voter.address,
        mint: mint.address,
        kind: 1,
      }),
    ]);

    await sendInstructions(voter, [
      await buildUpdateReactionInstruction({
        voter: voter.address,
        mint: mint.address,
        kind: 1, // Rug
      }),
    ]);
    project = await getDecodedProject(mint.address);
    expect(Number(project.safeReactions)).toBe(0);
    expect(Number(project.rugReactions)).toBe(1);

    // 7. Attester registry is admin-curated.
    const categories =
      ASSESSMENT_CATEGORY_BITS.Contract | ASSESSMENT_CATEGORY_BITS.Composite;
    await sendInstructions(admin, [
      await buildRegisterAttesterInstruction({
        admin: admin.address,
        wallet: attester.address,
        categories,
      }),
    ]);
    const attesterPda = await findAttesterPda(attester.address);
    let attesterAccount = decodeAttester(
      attesterPda,
      (await getAccountData(attesterPda))!,
    ) as any;
    expect(attesterAccount.active).toBe(true);
    expect(Number(attesterAccount.categories)).toBe(categories);

    await expectTxFailure(attacker, [
      await buildRegisterAttesterInstruction({
        admin: attacker.address,
        wallet: attacker.address,
        categories,
      }),
    ]);

    // 8. Attestations: append-only, category-scoped, expiry-bounded.
    const now = Math.floor(Date.now() / 1000);
    await sendInstructions(attester, [
      await buildSubmitAttestationInstruction({
        attester: attester.address,
        mint: mint.address,
        assessmentHash: sha256Bytes("assessment-v1"),
        category: 8, // Composite
        riskLevel: 2, // High
        confidence: 82,
        expiresAt: now + 3_600,
        seq: 0,
      }),
    ]);

    const projectPda = await findProjectPda(mint.address);
    const attestationPda = await findAttestationPda(
      projectPda,
      attester.address,
      0,
    );
    let attestation = decodeAttestation(
      attestationPda,
      (await getAccountData(attestationPda))!,
    ) as any;
    expect(attestation.riskLevelName).toBe("High");
    expect(attestation.categoryName).toBe("Composite");
    expect(attestation.revoked).toBe(false);
    expect(attestation.isValid).toBe(true);

    project = await getDecodedProject(mint.address);
    expect(project.currentAttestation).toBe(attestationPda);
    expect(Number(project.attestationCount)).toBe(1);

    // Unauthorized category (Liquidity not granted) must fail.
    await expectTxFailure(attester, [
      await buildSubmitAttestationInstruction({
        attester: attester.address,
        mint: mint.address,
        assessmentHash: sha256Bytes("assessment-liquidity"),
        category: 1,
        riskLevel: 1,
        confidence: 50,
        expiresAt: now + 3_600,
        seq: 1,
      }),
    ]);

    // Expiry beyond the configured maximum TTL must fail.
    await expectTxFailure(attester, [
      await buildSubmitAttestationInstruction({
        attester: attester.address,
        mint: mint.address,
        assessmentHash: sha256Bytes("assessment-expiry"),
        category: 8,
        riskLevel: 1,
        confidence: 50,
        expiresAt: now + 30 * 86_400,
        seq: 1,
      }),
    ]);

    attesterAccount = decodeAttester(
      attesterPda,
      (await getAccountData(attesterPda))!,
    ) as any;
    expect(Number(attesterAccount.attestationCount)).toBe(1);

    // Second attestation uses seq 1.
    await sendInstructions(attester, [
      await buildSubmitAttestationInstruction({
        attester: attester.address,
        mint: mint.address,
        assessmentHash: sha256Bytes("assessment-v2"),
        category: 8,
        riskLevel: 0,
        confidence: 91,
        expiresAt: now + 7_200,
        seq: 1,
      }),
    ]);
    const secondPda = await findAttestationPda(projectPda, attester.address, 1);
    expect(await getAccountData(secondPda)).not.toBeNull();

    // Admin can revoke; double revocation fails.
    await sendInstructions(admin, [
      await buildRevokeAttestationInstruction({
        signer: admin.address,
        mint: mint.address,
        attester: attester.address,
        seq: 0,
      }),
    ]);
    attestation = decodeAttestation(
      attestationPda,
      (await getAccountData(attestationPda))!,
    ) as any;
    expect(attestation.revoked).toBe(true);
    expect(attestation.isValid).toBe(false);

    await expectTxFailure(admin, [
      await buildRevokeAttestationInstruction({
        signer: admin.address,
        mint: mint.address,
        attester: attester.address,
        seq: 0,
      }),
    ]);

    // 9. Emergency pause blocks mutations and resumes cleanly.
    await sendInstructions(admin, [
      await buildPauseProtocolInstruction({ admin: admin.address, reason: 1 }),
    ]);
    const pausedConfig = decodeProtocolConfig(
      configPda,
      (await getAccountData(configPda))!,
    ) as any;
    expect(pausedConfig.paused).toBe(true);

    await expectTxFailure(authority, [
      await buildUpdateProjectMetadataInstruction({
        authority: authority.address,
        mint: mint.address,
        metadataUri: "https://aegis.test/paused.json",
      }),
    ]);
    await expectTxFailure(voter, [
      await buildUpdateReactionInstruction({
        voter: voter.address,
        mint: mint.address,
        kind: 2,
      }),
    ]);

    await sendInstructions(admin, [
      await buildResumeProtocolInstruction({ admin: admin.address }),
    ]);

    // 10. Two-step protocol admin transfer.
    await sendInstructions(admin, [
      await buildTransferProtocolAdminInstruction({
        admin: admin.address,
        newAdmin: nextAdmin.address,
      }),
    ]);
    await sendInstructions(nextAdmin, [
      await buildAcceptProtocolAdminInstruction({
        newAdmin: nextAdmin.address,
      }),
    ]);
    const transferredConfig = decodeProtocolConfig(
      configPda,
      (await getAccountData(configPda))!,
    ) as any;
    expect(transferredConfig.admin).toBe(nextAdmin.address);

    await expectTxFailure(admin, [
      await buildPauseProtocolInstruction({ admin: admin.address, reason: 2 }),
    ]);

    // 11. Two-step project authority transfer.
    await sendInstructions(authority, [
      await buildTransferProjectAuthorityInstruction({
        authority: authority.address,
        mint: mint.address,
        newAuthority: nextAuthority.address,
      }),
    ]);
    await sendInstructions(nextAuthority, [
      await buildAcceptProjectAuthorityInstruction({
        newAuthority: nextAuthority.address,
        mint: mint.address,
      }),
    ]);
    project = await getDecodedProject(mint.address);
    expect(project.authority).toBe(nextAuthority.address);
    expect(Number(project.version)).toBe(2);

    await expectTxFailure(authority, [
      await buildUpdateProjectMetadataInstruction({
        authority: authority.address,
        mint: mint.address,
        metadataUri: "https://aegis.test/old-authority.json",
      }),
    ]);
    await sendInstructions(nextAuthority, [
      await buildUpdateProjectMetadataInstruction({
        authority: nextAuthority.address,
        mint: mint.address,
        metadataUri: "https://aegis.test/new-authority.json",
      }),
    ]);

    // 12. Status transitions: admin suspend/resume, authority closure.
    await expectTxFailure(nextAuthority, [
      await buildUpdateProjectStatusInstruction({
        actor: nextAuthority.address,
        mint: mint.address,
        status: 1, // Suspended is admin-only
      }),
    ]);

    await sendInstructions(nextAdmin, [
      await buildUpdateProjectStatusInstruction({
        actor: nextAdmin.address,
        mint: mint.address,
        status: 1,
      }),
    ]);
    project = await getDecodedProject(mint.address);
    expect(project.statusName).toBe("Suspended");

    await expectTxFailure(voter, [
      await buildUpdateReactionInstruction({
        voter: voter.address,
        mint: mint.address,
        kind: 2,
      }),
    ]);

    await sendInstructions(nextAdmin, [
      await buildUpdateProjectStatusInstruction({
        actor: nextAdmin.address,
        mint: mint.address,
        status: 0,
      }),
    ]);

    // Cannot close a live project.
    await expectTxFailure(nextAuthority, [
      await buildCloseProjectInstruction({
        authority: nextAuthority.address,
        mint: mint.address,
      }),
    ]);

    await sendInstructions(nextAuthority, [
      await buildUpdateProjectStatusInstruction({
        actor: nextAuthority.address,
        mint: mint.address,
        status: 2, // Closed
      }),
    ]);

    await sendInstructions(nextAuthority, [
      await buildCloseProjectInstruction({
        authority: nextAuthority.address,
        mint: mint.address,
      }),
    ]);
    expect(await getAccountData(projectPda)).toBeNull();
  }, 180_000);
});
