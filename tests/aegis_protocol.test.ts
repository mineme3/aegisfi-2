import crypto from "node:crypto";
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
import { describe, expect, it } from "vitest";
import {
  buildCreateAttestationInstruction,
  buildDepositVaultInstruction,
  buildExecuteGuardedPayoutInstruction,
  buildInitializeVaultInstruction,
  buildUpdateAttestationInstruction,
  buildUpdatePolicyInstruction,
  buildWithdrawVaultInstruction,
  decodeGuardVault,
  decodeTokenAttestation,
  findGuardVaultPda,
  findTokenAttestationPda,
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

function sha256Hex(label: string): string {
  return crypto.createHash("sha256").update(label).digest("hex");
}

describe("aegis_protocol on-chain SVM integration", () => {
  it("enforces GuardVault lifecycle, TokenAttestation PDA, FirewallBlocked, override, daily limit, pause, and withdraw", async () => {
    const owner = await generateKeyPairSigner();
    const attester = await generateKeyPairSigner();
    const unauthorizedAttester = await generateKeyPairSigner();
    const safeMint = await generateKeyPairSigner();
    const trapMint = await generateKeyPairSigner();
    const recipient = await generateKeyPairSigner();

    await Promise.all([
      rpc.requestAirdrop(owner.address, lamports(5_000_000_000n)).send(),
      rpc.requestAirdrop(attester.address, lamports(2_000_000_000n)).send(),
      rpc
        .requestAirdrop(unauthorizedAttester.address, lamports(1_000_000_000n))
        .send(),
    ]);
    await new Promise((r) => setTimeout(r, 1200));

    // 1. Initialize GuardVault (minTrustScore=70, dailyLimit=0.5 SOL)
    const dailyLimit = 500_000_000n;
    const initIx = await buildInitializeVaultInstruction({
      owner: owner.address,
      minTrustScore: 70,
      dailyLimitLamports: dailyLimit,
    });
    await sendInstructions(owner, [initIx]);

    const vaultPda = await findGuardVaultPda(owner.address);
    const vaultAcc = await rpc
      .getAccountInfo(vaultPda, { encoding: "base64" })
      .send();
    expect(vaultAcc.value).not.toBeNull();
    const vaultDecoded = decodeGuardVault(
      vaultPda,
      Uint8Array.from(Buffer.from(vaultAcc.value!.data[0], "base64")),
      vaultAcc.value!.lamports,
    );
    expect(vaultDecoded?.minTrustScore).toBe(70);
    expect(vaultDecoded?.dailyLimitLamports).toBe(dailyLimit.toString());

    // 2. Deposit 1 SOL into GuardVault
    const depositIx = await buildDepositVaultInstruction({
      owner: owner.address,
      amountLamports: 1_000_000_000n,
    });
    await sendInstructions(owner, [depositIx]);

    // 3. Publish SAFE attestation (score 92) & BLOCK attestation (score 18)
    const safeHash = sha256Hex("safe-wsol");
    const trapHash = sha256Hex("trap-rugai");

    await sendInstructions(attester, [
      await buildCreateAttestationInstruction({
        attester: attester.address,
        mint: safeMint.address,
        trustScore: 92,
        verdict: "SAFE",
        flagsBitmask: 0,
        evidenceHashHex: safeHash,
      }),
    ]);

    await sendInstructions(attester, [
      await buildCreateAttestationInstruction({
        attester: attester.address,
        mint: trapMint.address,
        trustScore: 18,
        verdict: "BLOCK",
        flagsBitmask: 0b11000011,
        evidenceHashHex: trapHash,
      }),
    ]);

    const trapPda = await findTokenAttestationPda(trapMint.address);
    const trapAcc = await rpc
      .getAccountInfo(trapPda, { encoding: "base64" })
      .send();
    const trapDecoded = decodeTokenAttestation(
      trapPda,
      Uint8Array.from(Buffer.from(trapAcc.value!.data[0], "base64")),
    );
    expect(trapDecoded?.verdict).toBe("BLOCK");
    expect(trapDecoded?.trustScore).toBe(18);
    expect(trapDecoded?.evidenceHashHex).toBe(trapHash);

    // 4. Unauthorized attester cannot update existing attestation
    const unauthLogs = await expectTxFailure(unauthorizedAttester, [
      await buildUpdateAttestationInstruction({
        attester: unauthorizedAttester.address,
        mint: trapMint.address,
        trustScore: 99,
        verdict: "SAFE",
        flagsBitmask: 0,
        evidenceHashHex: safeHash,
      }),
    ]);
    expect(unauthLogs).toContain("UnauthorizedAttester");

    // 5. Guarded payout against BLOCK token MUST fail with FirewallBlocked
    const blockedLogs = await expectTxFailure(owner, [
      await buildExecuteGuardedPayoutInstruction({
        owner: owner.address,
        targetMint: trapMint.address,
        destination: recipient.address as Address,
        amountLamports: 100_000_000n,
        overrideBlock: false,
      }),
    ]);
    expect(blockedLogs).toContain("FirewallBlocked");

    // 6. Guarded payout against SAFE token succeeds
    await sendInstructions(owner, [
      await buildExecuteGuardedPayoutInstruction({
        owner: owner.address,
        targetMint: safeMint.address,
        destination: recipient.address as Address,
        amountLamports: 200_000_000n,
        overrideBlock: false,
      }),
    ]);
    const recBalance = await rpc.getBalance(recipient.address).send();
    expect(recBalance.value).toBe(200_000_000n);

    // 7. Explicit owner override works and increments overrideCount
    await sendInstructions(owner, [
      await buildExecuteGuardedPayoutInstruction({
        owner: owner.address,
        targetMint: trapMint.address,
        destination: recipient.address as Address,
        amountLamports: 100_000_000n,
        overrideBlock: true,
      }),
    ]);

    // 8. Exceeding daily spend cap fails with DailyLimitExceeded (spent 0.3 / 0.5 SOL; trying +0.3 SOL)
    const dailyLogs = await expectTxFailure(owner, [
      await buildExecuteGuardedPayoutInstruction({
        owner: owner.address,
        targetMint: safeMint.address,
        destination: recipient.address as Address,
        amountLamports: 300_000_000n,
        overrideBlock: false,
      }),
    ]);
    expect(dailyLogs).toContain("DailyLimitExceeded");

    // 9. Pause vault blocks guarded payout but still permits owner withdraw_vault
    await sendInstructions(owner, [
      await buildUpdatePolicyInstruction({
        owner: owner.address,
        minTrustScore: 70,
        dailyLimitLamports: dailyLimit,
        isPaused: true,
      }),
    ]);
    const pausedLogs = await expectTxFailure(owner, [
      await buildExecuteGuardedPayoutInstruction({
        owner: owner.address,
        targetMint: safeMint.address,
        destination: recipient.address as Address,
        amountLamports: 50_000_000n,
        overrideBlock: false,
      }),
    ]);
    expect(pausedLogs).toContain("VaultPaused");

    await sendInstructions(owner, [
      await buildWithdrawVaultInstruction({
        owner: owner.address,
        amountLamports: 400_000_000n,
      }),
    ]);

    const finalVaultAcc = await rpc
      .getAccountInfo(vaultPda, { encoding: "base64" })
      .send();
    const finalVault = decodeGuardVault(
      vaultPda,
      Uint8Array.from(Buffer.from(finalVaultAcc.value!.data[0], "base64")),
      finalVaultAcc.value!.lamports,
    );
    expect(finalVault?.overrideCount).toBe(1);
    expect(finalVault?.isPaused).toBe(true);
    expect(finalVault?.spentTodayLamports).toBe("300000000");
  }, 45_000);
});
