import { address } from "@solana/kit";
import { describe, expect, it } from "vitest";
import { runAegisAudit } from "@/lib/agent/aegis-agent";
import { TRAP_DEMO_MINT, WSOL_MINT } from "@/lib/demo-presets";
import { isPublicHttpUrl } from "@/lib/firecrawl/analyzer";
import {
  buildExecuteGuardedPayoutInstruction,
  buildInitializeVaultInstruction,
  findGuardVaultPda,
  findTokenAttestationPda,
} from "@/lib/solana/aegis-program";

describe("AegisAgent & Security Guards", () => {
  it("blocks private/internal URLs in SSRF guard", () => {
    expect(isPublicHttpUrl("http://127.0.0.1:8080/admin")).toBe(false);
    expect(isPublicHttpUrl("http://169.254.169.254/latest/meta-data")).toBe(
      false,
    );
    expect(isPublicHttpUrl("http://localhost:3000")).toBe(false);
    expect(isPublicHttpUrl("file:///etc/passwd")).toBe(false);
    expect(isPublicHttpUrl("https://solana.com")).toBe(true);
  });

  it("produces deterministic BLOCK verdict and evidence hash for trap-rug-token preset", async () => {
    const res = await runAegisAudit({
      presetId: "trap-rug-token",
      publishAttestation: false,
    });

    expect(res.mintAddress).toBe(TRAP_DEMO_MINT);
    expect(res.verdict).toBe("BLOCK");
    expect(res.hardBlocked).toBe(true);
    expect(res.trustScore).toBeLessThanOrEqual(35);
    expect(res.evidenceHashHex).toMatch(/^[0-9a-f]{64}$/);
    expect(res.offchainSnapshot.contradictions.length).toBeGreaterThan(0);
    expect(res.agentTrace.length).toBeGreaterThanOrEqual(3);
  });

  it("derives canonical PDAs and builds valid GuardVault instructions", async () => {
    const owner = address("11111111111111111111111111111111");
    const mint = address(WSOL_MINT);
    const [vaultPda, attPda] = await Promise.all([
      findGuardVaultPda(owner),
      findTokenAttestationPda(mint),
    ]);

    expect(vaultPda).toBeTruthy();
    expect(attPda).toBeTruthy();

    const initIx = await buildInitializeVaultInstruction({
      owner,
      minTrustScore: 70,
      dailyLimitLamports: 500_000_000n,
    });
    expect(initIx.data?.length).toBe(17);
    expect(initIx.accounts?.length).toBe(3);

    const payoutIx = await buildExecuteGuardedPayoutInstruction({
      owner,
      targetMint: mint,
      destination: owner,
      amountLamports: 100_000_000n,
      overrideBlock: false,
    });
    expect(payoutIx.data?.length).toBe(17);
    expect(payoutIx.accounts?.length).toBe(5);
  });
});
