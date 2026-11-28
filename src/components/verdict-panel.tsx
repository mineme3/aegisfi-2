"use client";

import {
  CheckIcon,
  CopyIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  ShieldQuestionIcon,
  Volume2Icon,
} from "lucide-react";
import { useState } from "react";
import { AddressDisplay } from "@/components/sol/address-display";
import { HealthBar } from "@/components/sol/health-bar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { AuditResult } from "@/lib/types";
import { cn } from "@/lib/utils";

interface VerdictPanelProps {
  audit: AuditResult | null;
  isScanning: boolean;
  isSpeaking: boolean;
  onReplayVoice: (text: string) => void;
}

const VERDICT_STYLES = {
  SAFE: {
    badge: "bg-emerald-500/15 text-emerald-400 border-emerald-500/40",
    ring: "border-emerald-500/30",
    icon: ShieldCheckIcon,
    label: "SAFE",
  },
  CAUTION: {
    badge: "bg-amber-500/15 text-amber-400 border-amber-500/40",
    ring: "border-amber-500/30",
    icon: ShieldQuestionIcon,
    label: "CAUTION",
  },
  BLOCK: {
    badge: "bg-red-500/15 text-red-400 border-red-500/40",
    ring: "border-red-500/40",
    icon: ShieldAlertIcon,
    label: "BLOCKED",
  },
} as const;

export function VerdictPanel({
  audit,
  isScanning,
  isSpeaking,
  onReplayVoice,
}: VerdictPanelProps) {
  const [copiedHash, setCopiedHash] = useState(false);

  if (isScanning && !audit) {
    return (
      <div className="rounded-xl border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <Skeleton className="h-6 w-44" />
          <Skeleton className="h-7 w-24 rounded-full" />
        </div>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-16 w-full" />
      </div>
    );
  }

  if (!audit) {
    return (
      <div className="rounded-xl border border-dashed bg-card/50 p-6 text-center">
        <ShieldCheckIcon className="mx-auto size-9 text-primary/70" />
        <h3 className="mt-2 text-base font-semibold">
          Ready to Verify Token & Protocol Safety
        </h3>
        <p className="mt-1 text-xs sm:text-sm text-muted-foreground max-w-md mx-auto">
          Click <strong>Demo: Trap Token</strong> or{" "}
          <strong>Demo: Verified Safe</strong> above, or enter any Solana mint
          and project URL to run the autonomous audit.
        </p>
      </div>
    );
  }

  const style = VERDICT_STYLES[audit.verdict];
  const VerdictIcon = style.icon;
  const explorerSuffix =
    audit.cluster === "devnet" ? "?cluster=devnet" : "";

  const copyEvidenceHash = async () => {
    try {
      await navigator.clipboard.writeText(audit.evidenceHashHex);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section
      className={cn(
        "rounded-xl border bg-card p-4 sm:p-5 space-y-4 transition-colors",
        style.ring,
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-bold tracking-tight">
              {audit.tokenName}
            </h3>
            <span className="rounded bg-secondary px-2 py-0.5 text-xs font-mono text-secondary-foreground">
              {audit.tokenSymbol}
            </span>
          </div>
          {audit.mintAddress && (
            <div className="mt-1 flex items-center gap-2 text-xs text-muted-foreground">
              <span>Mint:</span>
              <AddressDisplay
                address={audit.mintAddress}
                truncateChars={[6, 6]}
                explorerUrl={`https://explorer.solana.com/address`}
                className="text-xs"
              />
            </div>
          )}
        </div>

        <span
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-wide",
            style.badge,
          )}
        >
          <VerdictIcon className="size-4" />
          {style.label}
        </span>
      </div>

      <HealthBar
        value={audit.trustScore}
        label="AegisFi Trust Score"
        showValue
      />

      <div className="rounded-lg border bg-background/60 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
            ElevenLabs Spoken Briefing
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => onReplayVoice(audit.spokenSummary)}
            className="gap-1.5 text-primary hover:text-primary"
          >
            <Volume2Icon
              className={cn("size-3.5", isSpeaking && "animate-pulse")}
            />
            {isSpeaking ? "Speaking…" : "Replay Audio"}
          </Button>
        </div>
        <p className="text-sm leading-relaxed text-foreground/90">
          “{audit.spokenSummary}”
        </p>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs">
        <div className="rounded-lg border bg-background/40 px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-muted-foreground">SHA-256 Evidence</span>
          <button
            type="button"
            onClick={copyEvidenceHash}
            className="inline-flex items-center gap-1.5 font-mono text-foreground hover:text-primary cursor-pointer"
            title={audit.evidenceHashHex}
          >
            {audit.evidenceHashHex.slice(0, 10)}…
            {copiedHash ? (
              <CheckIcon className="size-3.5 text-emerald-400" />
            ) : (
              <CopyIcon className="size-3.5" />
            )}
          </button>
        </div>

        <div className="rounded-lg border bg-background/40 px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-muted-foreground">Attestation PDA</span>
          {audit.attestationPda ? (
            <AddressDisplay
              address={audit.attestationPda}
              truncateChars={[4, 4]}
              explorerUrl={`https://explorer.solana.com/address`}
              className="text-xs"
            />
          ) : (
            <span className="text-muted-foreground">Off-chain only</span>
          )}
        </div>
      </div>

      {audit.attestationTx && (
        <div className="flex items-center justify-between rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs">
          <span className="text-emerald-300 font-medium">
            Anchored On-Chain ({audit.cluster})
          </span>
          <a
            href={`https://explorer.solana.com/tx/${audit.attestationTx}${explorerSuffix}`}
            target="_blank"
            rel="noopener noreferrer"
            className="font-mono text-emerald-400 underline underline-offset-2"
          >
            {audit.attestationTx.slice(0, 8)}…{audit.attestationTx.slice(-6)}
          </a>
        </div>
      )}

      {audit.degradedSources.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-amber-300/90">
          <span className="font-medium">Fallback sources active:</span>
          {audit.degradedSources.map((src) => (
            <span
              key={src}
              className="rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 font-mono"
            >
              {src}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}
