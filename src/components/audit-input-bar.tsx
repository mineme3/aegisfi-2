"use client";

import {
  AlertTriangleIcon,
  CheckCircle2Icon,
  GlobeIcon,
  Loader2Icon,
  SearchIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { DemoPreset } from "@/lib/demo-presets";
import { cn } from "@/lib/utils";

const SCAN_STEPS = [
  "1. Inspecting Solana Account",
  "2. Crawling Site via Firecrawl",
  "3. Cross-Checking Claims",
  "4. Speaking Briefing",
];

interface AuditInputBarProps {
  mintAddress: string;
  projectUrl: string;
  onMintChange: (value: string) => void;
  onUrlChange: (value: string) => void;
  onRunAudit: () => void;
  onRunPreset: (presetId: DemoPreset["id"]) => void;
  isScanning: boolean;
  activeStep: number;
}

export function AuditInputBar({
  mintAddress,
  projectUrl,
  onMintChange,
  onUrlChange,
  onRunAudit,
  onRunPreset,
  isScanning,
  activeStep,
}: AuditInputBarProps) {
  return (
    <section className="rounded-2xl border border-[#252E38] bg-[#11171D] p-4 sm:p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            Autonomous Rug-Shield Scanner
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Inspects Solana RPC mint authorities, Token-2022 extensions, and
            live project websites via Firecrawl.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isScanning}
            onClick={() => onRunPreset("trap-rug-token")}
            className="border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20 hover:text-red-200 gap-1.5"
          >
            <ShieldAlertIcon className="size-3.5" />
            Demo: Trap Token (Rug Shield)
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={isScanning}
            onClick={() => onRunPreset("verified-safe-token")}
            className="border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 hover:text-emerald-200 gap-1.5"
          >
            <ShieldCheckIcon className="size-3.5" />
            Demo: Verified Safe (WSOL)
          </Button>
        </div>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onRunAudit();
        }}
        className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-[1fr_1fr_auto]"
      >
        <div className="relative">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={mintAddress}
            onChange={(e) => onMintChange(e.target.value)}
            placeholder="Solana Token Mint Address (e.g. So111...)"
            className="pl-9 font-mono text-xs sm:text-sm"
            disabled={isScanning}
            aria-label="Solana Token Mint Address"
          />
        </div>
        <div className="relative">
          <GlobeIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={projectUrl}
            onChange={(e) => onUrlChange(e.target.value)}
            placeholder="Project Website URL (https://...)"
            className="pl-9 text-xs sm:text-sm"
            disabled={isScanning}
            aria-label="Project Website URL"
          />
        </div>
        <Button
          type="submit"
          disabled={isScanning || (!mintAddress.trim() && !projectUrl.trim())}
          className="gap-2 font-semibold"
        >
          {isScanning ? (
            <>
              <Loader2Icon className="size-4 animate-spin" />
              Auditing…
            </>
          ) : (
            <>
              <AlertTriangleIcon className="size-4" />
              Run Aegis Audit
            </>
          )}
        </Button>
      </form>

      {isScanning && (
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SCAN_STEPS.map((label, idx) => {
            const done = idx < activeStep;
            const current = idx === activeStep;
            return (
              <div
                key={label}
                className={cn(
                  "flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition-colors",
                  done && "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
                  current && "border-primary/60 bg-primary/10 text-foreground",
                  !done && !current && "border-border/60 text-muted-foreground",
                )}
              >
                {done ? (
                  <CheckCircle2Icon className="size-3.5 shrink-0 text-emerald-400" />
                ) : current ? (
                  <Loader2Icon className="size-3.5 shrink-0 animate-spin text-primary" />
                ) : (
                  <span className="size-2 rounded-full bg-muted-foreground/40 shrink-0" />
                )}
                <span className="truncate">{label}</span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
