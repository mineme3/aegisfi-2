"use client";

import { address, isAddress } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  Loader2Icon,
  LockIcon,
  PauseCircleIcon,
  PlayCircleIcon,
  RefreshCwIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  VaultIcon,
} from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { useAegisClient } from "@/components/providers";
import { ActionBox } from "@/components/sol/action-box";
import { AddressDisplay } from "@/components/sol/address-display";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { WSOL_MINT } from "@/lib/demo-presets";
import {
  buildDepositVaultInstruction,
  buildExecuteGuardedPayoutInstruction,
  buildInitializeVaultInstruction,
  buildUpdatePolicyInstruction,
  buildWithdrawVaultInstruction,
  decodeGuardVault,
  findGuardVaultPda,
  getAegisProgramId,
} from "@/lib/solana/aegis-program";
import {
  sendInstructionsWithVersionFallback,
  simulateInstructions,
  type SimulationPreviewResult,
} from "@/lib/solana/client-tx";
import { getCluster } from "@/lib/solana/rpc";
import type {
  AuditResult,
  GuardVaultAccount,
  TxActionType,
} from "@/lib/types";

const SOL_ICON =
  "https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png";

const LAMPORTS_PER_SOL = 1_000_000_000;
const emptySubscribe = () => () => {};

function formatSol(lamportsStr: string): string {
  const num = Number(lamportsStr) / LAMPORTS_PER_SOL;
  return Number.isFinite(num) ? num.toFixed(4) : "0.0000";
}

function parseSolToLamports(solInput: string): bigint {
  const parsed = Number.parseFloat(solInput);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0n;
  return BigInt(Math.round(parsed * LAMPORTS_PER_SOL));
}

interface GuardedSwapPanelProps {
  audit: AuditResult | null;
  amountSol: string;
  onAmountSolChange: (value: string) => void;
  destinationAddress: string;
  onDestinationChange: (value: string) => void;
  onTxSuccess?: () => void;
}

export function GuardedSwapPanel({
  audit,
  amountSol,
  onAmountSolChange,
  destinationAddress,
  onDestinationChange,
  onTxSuccess,
}: GuardedSwapPanelProps) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const client = useAegisClient();
  const rawConnected = useConnectedWallet(client);
  const connected = mounted ? rawConnected : null;
  const cluster = getCluster();
  const programId = getAegisProgramId();

  const [walletBalanceSol, setWalletBalanceSol] = useState<string>("0.0000");
  const [vault, setVault] = useState<GuardVaultAccount | null>(null);
  const [loadingVault, setLoadingVault] = useState(false);

  const [initMinScore, setInitMinScore] = useState("70");
  const [initDailySol, setInitDailySol] = useState("0.5");
  const [vaultDeltaSol, setVaultDeltaSol] = useState("0.2");

  const [cautionAckScanId, setCautionAckScanId] = useState<string | null>(null);
  const [overrideModalOpen, setOverrideModalOpen] = useState(false);
  const [simState, setSimState] = useState<{
    scanId: string | null;
    result: SimulationPreviewResult | null;
  }>({ scanId: null, result: null });
  const [isSimulating, setIsSimulating] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [txStatus, setTxStatus] = useState<{
    type: "success" | "error";
    message: string;
    signature?: string;
    txVersion?: string;
  } | null>(null);

  const currentScanId = audit?.scanId ?? null;
  const cautionAck = cautionAckScanId !== null && cautionAckScanId === currentScanId;
  const simResult = simState.scanId === currentScanId ? simState.result : null;

  const fetchVaultSnapshot = useCallback(async () => {
    if (!connected) {
      return { balance: "0.0000", vault: null as GuardVaultAccount | null };
    }
    const ownerAddr = address(connected.account.address);
    const vaultPda = await findGuardVaultPda(ownerAddr, programId);
    const [balRes, vaultRes] = await Promise.all([
      client.rpc.getBalance(ownerAddr).send(),
      client.rpc.getAccountInfo(vaultPda, { encoding: "base64" }).send(),
    ]);

    let decodedVault: GuardVaultAccount | null = null;
    if (vaultRes.value) {
      const bytes = Uint8Array.from(
        Buffer.from(vaultRes.value.data[0], "base64"),
      );
      decodedVault = decodeGuardVault(
        vaultPda,
        bytes,
        vaultRes.value.lamports,
      );
    }
    return {
      balance: formatSol(balRes.value.toString()),
      vault: decodedVault,
    };
  }, [client, connected, programId]);

  const refreshVaultState = useCallback(async () => {
    if (!connected) {
      setVault(null);
      setWalletBalanceSol("0.0000");
      return;
    }
    setLoadingVault(true);
    try {
      const snap = await fetchVaultSnapshot();
      setWalletBalanceSol(snap.balance);
      setVault(snap.vault);
    } catch {
      // Keep previous state on transient RPC error
    } finally {
      setLoadingVault(false);
    }
  }, [connected, fetchVaultSnapshot]);

  useEffect(() => {
    let cancelled = false;
    fetchVaultSnapshot()
      .then((snap) => {
        if (cancelled) return;
        setWalletBalanceSol(snap.balance);
        setVault(snap.vault);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [fetchVaultSnapshot]);

  const effectiveDestination =
    destinationAddress || connected?.account.address || "";

  const recordReceipt = async (params: {
    actionType: TxActionType;
    amountLamports: bigint;
    txSignature: string;
    destination?: string;
    overrideUsed?: boolean;
  }) => {
    if (!connected) return;
    await fetch("/api/tx/receipt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        scanId: audit?.scanId,
        walletAddress: connected.account.address,
        cluster,
        actionType: params.actionType,
        mintAddress: audit?.mintAddress ?? undefined,
        destinationAddress: params.destination,
        amountLamports: params.amountLamports.toString(),
        txSignature: params.txSignature,
        overrideUsed: params.overrideUsed ?? false,
      }),
    }).catch(() => undefined);
  };

  const handleInitializeVault = async () => {
    if (!connected) return;
    setIsSubmitting(true);
    setTxStatus(null);
    try {
      const minTrustScore = Math.max(
        0,
        Math.min(100, Number.parseInt(initMinScore, 10) || 70),
      );
      const dailyLimitLamports = parseSolToLamports(initDailySol);
      if (dailyLimitLamports <= 0n) {
        throw new Error("Enter a positive daily SOL limit.");
      }
      const ix = await buildInitializeVaultInstruction({
        owner: address(connected.account.address),
        minTrustScore,
        dailyLimitLamports,
        programId,
      });
      const res = await sendInstructionsWithVersionFallback(client, [ix]);
      await recordReceipt({
        actionType: "vault_init",
        amountLamports: 0n,
        txSignature: res.signature,
      });
      setTxStatus({
        type: "success",
        message: "GuardVault PDA initialized on Devnet.",
        signature: res.signature,
        txVersion: res.txVersionUsed,
      });
      await refreshVaultState();
      onTxSuccess?.();
    } catch (err) {
      setTxStatus({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to initialize GuardVault",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDepositOrWithdraw = async (mode: "deposit" | "withdraw") => {
    if (!connected) return;
    setIsSubmitting(true);
    setTxStatus(null);
    try {
      const lamports = parseSolToLamports(vaultDeltaSol);
      if (lamports <= 0n) {
        throw new Error("Enter a positive SOL amount.");
      }
      const owner = address(connected.account.address);
      const ix =
        mode === "deposit"
          ? await buildDepositVaultInstruction({
              owner,
              amountLamports: lamports,
              programId,
            })
          : await buildWithdrawVaultInstruction({
              owner,
              amountLamports: lamports,
              programId,
            });
      const res = await sendInstructionsWithVersionFallback(client, [ix]);
      await recordReceipt({
        actionType: mode === "deposit" ? "vault_deposit" : "vault_withdraw",
        amountLamports: lamports,
        txSignature: res.signature,
      });
      setTxStatus({
        type: "success",
        message:
          mode === "deposit"
            ? `Deposited ${vaultDeltaSol} SOL into GuardVault.`
            : `Withdrew ${vaultDeltaSol} SOL from GuardVault.`,
        signature: res.signature,
        txVersion: res.txVersionUsed,
      });
      await refreshVaultState();
      onTxSuccess?.();
    } catch (err) {
      setTxStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Vault operation failed",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleTogglePause = async () => {
    if (!connected || !vault) return;
    setIsSubmitting(true);
    setTxStatus(null);
    try {
      const ix = await buildUpdatePolicyInstruction({
        owner: address(connected.account.address),
        minTrustScore: vault.minTrustScore,
        dailyLimitLamports: BigInt(vault.dailyLimitLamports),
        isPaused: !vault.isPaused,
        programId,
      });
      const res = await sendInstructionsWithVersionFallback(client, [ix]);
      setTxStatus({
        type: "success",
        message: vault.isPaused
          ? "GuardVault resumed."
          : "GuardVault emergency-paused.",
        signature: res.signature,
        txVersion: res.txVersionUsed,
      });
      await refreshVaultState();
    } catch (err) {
      setTxStatus({
        type: "error",
        message: err instanceof Error ? err.message : "Failed to update policy",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildPayoutIx = async (overrideBlock: boolean) => {
    if (!connected) {
      throw new Error("Connect your Solana wallet first.");
    }
    const targetMintStr = audit?.mintAddress || WSOL_MINT;
    if (!isAddress(targetMintStr)) {
      throw new Error("Target mint address is invalid.");
    }
    const destStr = effectiveDestination.trim();
    if (!isAddress(destStr)) {
      throw new Error("Destination Solana address is invalid.");
    }
    const lamports = parseSolToLamports(amountSol);
    if (lamports <= 0n) {
      throw new Error("Enter a payout amount greater than 0 SOL.");
    }

    return {
      ix: await buildExecuteGuardedPayoutInstruction({
        owner: address(connected.account.address),
        targetMint: address(targetMintStr),
        destination: address(destStr),
        amountLamports: lamports,
        overrideBlock,
        programId,
      }),
      lamports,
      destStr,
    };
  };

  const handleSimulatePayout = async () => {
    if (!connected) return;
    setIsSimulating(true);
    setSimState({ scanId: currentScanId, result: null });
    try {
      const { ix } = await buildPayoutIx(false);
      const preview = await simulateInstructions(
        client,
        address(connected.account.address),
        [ix],
      );
      setSimState({ scanId: currentScanId, result: preview });
    } catch (err) {
      setSimState({
        scanId: currentScanId,
        result: {
          ok: false,
          unitsConsumed: null,
          logs: [],
          errorMessage:
            err instanceof Error ? err.message : "Simulation failed",
        },
      });
    } finally {
      setIsSimulating(false);
    }
  };

  const handleExecutePayout = async (overrideBlock: boolean) => {
    if (!connected) return;
    setIsSubmitting(true);
    setTxStatus(null);
    try {
      const { ix, lamports, destStr } = await buildPayoutIx(overrideBlock);
      const res = await sendInstructionsWithVersionFallback(client, [ix]);
      await recordReceipt({
        actionType: overrideBlock ? "override_payout" : "guarded_payout",
        amountLamports: lamports,
        txSignature: res.signature,
        destination: destStr,
        overrideUsed: overrideBlock,
      });
      setTxStatus({
        type: "success",
        message: overrideBlock
          ? "Guarded payout executed with explicit risk override."
          : "Guarded payout verified by on-chain GuardVault and confirmed.",
        signature: res.signature,
        txVersion: res.txVersionUsed,
      });
      setOverrideModalOpen(false);
      await refreshVaultState();
      onTxSuccess?.();
    } catch (err) {
      setTxStatus({
        type: "error",
        message:
          err instanceof Error ? err.message : "Guarded payout rejected",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const isBlocked = audit?.verdict === "BLOCK";
  const isCaution = audit?.verdict === "CAUTION";
  const executeDisabled =
    !connected ||
    !vault ||
    vault.isPaused ||
    isSubmitting ||
    isBlocked ||
    (isCaution && !cautionAck);

  const submitLabel = !connected
    ? "Connect Wallet to Execute"
    : !vault
      ? "Initialize GuardVault First"
      : vault.isPaused
        ? "GuardVault Paused"
        : isBlocked
          ? "Blocked by AegisFi Shield"
          : isSubmitting
            ? "Signing & Confirming…"
            : "Execute Guarded Payout";

  const explorerSuffix = cluster === "devnet" ? "?cluster=devnet" : "";

  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <VaultIcon className="size-4 text-primary" />
          <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            On-Chain GuardVault & Execution Firewall
          </h3>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          onClick={() => refreshVaultState()}
          disabled={loadingVault || !connected}
          className="gap-1"
        >
          <RefreshCwIcon
            className={`size-3.5 ${loadingVault ? "animate-spin" : ""}`}
          />
          Refresh
        </Button>
      </div>

      {!connected ? (
        <div className="rounded-lg border border-dashed p-4 text-xs text-muted-foreground">
          Connect a Solana Devnet wallet in the header to initialize your
          personal <code className="text-foreground">GuardVault</code> PDA,
          deposit SOL, and test on-chain{" "}
          <code className="text-foreground">FirewallBlocked</code> enforcement.
        </div>
      ) : !vault ? (
        <div className="rounded-lg border bg-background/50 p-4 space-y-3">
          <div className="text-xs text-muted-foreground">
            No GuardVault PDA found for your wallet ({walletBalanceSol} SOL
            available). Create your personal vault on Devnet:
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="text-[11px] text-muted-foreground">
                Min Trust Score (0–100)
              </label>
              <Input
                type="number"
                min={0}
                max={100}
                value={initMinScore}
                onChange={(e) => setInitMinScore(e.target.value)}
                className="mt-1 font-mono text-xs"
              />
            </div>
            <div>
              <label className="text-[11px] text-muted-foreground">
                Daily Cap (SOL)
              </label>
              <Input
                type="number"
                step="0.1"
                min="0.01"
                value={initDailySol}
                onChange={(e) => setInitDailySol(e.target.value)}
                className="mt-1 font-mono text-xs"
              />
            </div>
          </div>
          <Button
            onClick={handleInitializeVault}
            disabled={isSubmitting}
            className="w-full gap-2"
          >
            {isSubmitting ? (
              <Loader2Icon className="size-4 animate-spin" />
            ) : (
              <ShieldCheckIcon className="size-4" />
            )}
            Initialize GuardVault PDA
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="rounded-lg border bg-background/50 p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">Vault PDA</span>
              <AddressDisplay
                address={vault.address}
                truncateChars={[5, 5]}
                explorerUrl="https://explorer.solana.com/address"
                className="text-xs"
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-1">
              <div>
                <div className="text-[11px] text-muted-foreground">
                  Spendable
                </div>
                <div className="font-mono font-semibold text-foreground">
                  {formatSol(vault.spendableLamports)} SOL
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  Daily Spent
                </div>
                <div className="font-mono font-semibold text-foreground">
                  {formatSol(vault.spentTodayLamports)} /{" "}
                  {formatSol(vault.dailyLimitLamports)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground">
                  Min Score
                </div>
                <div className="font-mono font-semibold text-primary">
                  {vault.minTrustScore}/100
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t">
              <Input
                type="number"
                step="0.05"
                min="0.01"
                value={vaultDeltaSol}
                onChange={(e) => setVaultDeltaSol(e.target.value)}
                className="w-24 h-8 font-mono text-xs"
                aria-label="Vault SOL Amount"
              />
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => handleDepositOrWithdraw("deposit")}
              >
                Deposit SOL
              </Button>
              <Button
                type="button"
                size="xs"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => handleDepositOrWithdraw("withdraw")}
              >
                Withdraw SOL
              </Button>
              <Button
                type="button"
                size="xs"
                variant={vault.isPaused ? "default" : "destructive"}
                disabled={isSubmitting}
                onClick={handleTogglePause}
                className="ml-auto gap-1"
              >
                {vault.isPaused ? (
                  <>
                    <PlayCircleIcon className="size-3.5" /> Resume
                  </>
                ) : (
                  <>
                    <PauseCircleIcon className="size-3.5" /> Pause
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2.5">
        <div>
          <label className="text-[11px] text-muted-foreground">
            Payout Recipient Address (Devnet)
          </label>
          <Input
            value={effectiveDestination}
            onChange={(e) => onDestinationChange(e.target.value)}
            placeholder="Recipient Solana Address"
            className="mt-1 font-mono text-xs"
          />
        </div>

        <ActionBox
          label={`Guarded SOL Payout (${audit?.tokenSymbol ?? "WSOL"} Policy Check)`}
          tokens={[{ icon: SOL_ICON, symbol: "SOL" }]}
          defaultToken="SOL"
          balance={vault ? formatSol(vault.spendableLamports) : walletBalanceSol}
          value={amountSol}
          onValueChange={onAmountSolChange}
          submitLabel={submitLabel}
          disabled={executeDisabled}
          onSubmit={() => handleExecutePayout(false)}
          details={[
            {
              label: "Target Attestation",
              value: audit
                ? `${audit.verdict} (${audit.trustScore}/100)`
                : "Not audited yet",
              className:
                audit?.verdict === "BLOCK"
                  ? "text-red-400 font-semibold"
                  : audit?.verdict === "CAUTION"
                    ? "text-amber-400 font-semibold"
                    : "text-emerald-400 font-semibold",
            },
            {
              label: "Program ID",
              value: `${programId.slice(0, 6)}…${programId.slice(-4)}`,
              className: "font-mono text-xs",
            },
          ]}
        />

        {isCaution && (
          <label className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200 cursor-pointer">
            <input
              type="checkbox"
              checked={cautionAck}
              onChange={(e) =>
                setCautionAckScanId(e.target.checked ? currentScanId : null)
              }
              className="mt-0.5"
            />
            <span>
              I acknowledge the moderate risk flags for {audit?.tokenSymbol}{" "}
              and want to execute this guarded payout.
            </span>
          </label>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!connected || !vault || isSimulating}
            onClick={handleSimulatePayout}
            className="gap-1.5 text-xs"
          >
            {isSimulating ? (
              <Loader2Icon className="size-3.5 animate-spin" />
            ) : (
              <CheckCircle2Icon className="size-3.5 text-primary" />
            )}
            Pre-Sign Simulation
          </Button>

          {isBlocked && vault && connected && (
            <button
              type="button"
              onClick={() => setOverrideModalOpen(true)}
              className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-red-300 underline underline-offset-2 cursor-pointer"
            >
              <LockIcon className="size-3" />
              Inspect Risk Override
            </button>
          )}
        </div>

        {simResult && (
          <div
            className={`rounded-lg border p-3 text-xs space-y-1 ${
              simResult.ok
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                : "border-red-500/40 bg-red-500/10 text-red-200"
            }`}
          >
            <div className="font-semibold flex items-center justify-between">
              <span>
                {simResult.ok
                  ? "Simulation Passed"
                  : "Simulation Blocked / Failed"}
              </span>
              {simResult.unitsConsumed && (
                <span className="font-mono">
                  {simResult.unitsConsumed} CU
                </span>
              )}
            </div>
            {simResult.errorMessage && (
              <p className="font-mono text-[11px]">{simResult.errorMessage}</p>
            )}
          </div>
        )}

        {txStatus && (
          <div
            className={`rounded-lg border p-3 text-xs space-y-1 ${
              txStatus.type === "success"
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-200"
                : "border-red-500/40 bg-red-500/10 text-red-200"
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-medium">{txStatus.message}</span>
              {txStatus.txVersion && (
                <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                  {txStatus.txVersion}
                </span>
              )}
            </div>
            {txStatus.signature && (
              <a
                href={`https://explorer.solana.com/tx/${txStatus.signature}${explorerSuffix}`}
                target="_blank"
                rel="noopener noreferrer"
                className="font-mono underline underline-offset-2 block truncate"
              >
                View Tx: {txStatus.signature}
              </a>
            )}
          </div>
        )}
      </div>

      <Dialog open={overrideModalOpen} onOpenChange={setOverrideModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-400">
              <ShieldAlertIcon className="size-5" />
              Confirm High-Risk Firewall Override
            </DialogTitle>
            <DialogDescription>
              AegisFi blocked <strong>{audit?.tokenSymbol}</strong> (Trust Score{" "}
              {audit?.trustScore}/100). Overriding sets{" "}
              <code>override_block = true</code> on-chain and increments your
              vault’s <code>override_count</code>.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2 text-xs">
            {(audit?.findings ?? [])
              .filter((f) => f.severity === "critical")
              .map((f, idx) => (
                <div
                  key={`${f.code}-${idx}`}
                  className="flex items-start gap-2 rounded border border-red-500/30 bg-red-500/10 p-2.5 text-red-200"
                >
                  <AlertTriangleIcon className="size-4 shrink-0 text-red-400 mt-0.5" />
                  <div>
                    <div className="font-semibold">{f.title}</div>
                    <div className="text-red-200/80">{f.detail}</div>
                  </div>
                </div>
              ))}
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setOverrideModalOpen(false)}
            >
              Keep Shield Active
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isSubmitting}
              onClick={() => handleExecutePayout(true)}
            >
              {isSubmitting ? "Executing…" : "Override & Execute on Devnet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
