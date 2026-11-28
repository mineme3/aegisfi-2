"use client";

import {
  AlertCircleIcon,
  BotIcon,
  CheckCircle2Icon,
  CpuIcon,
  ExternalLinkIcon,
  GlobeIcon,
  XCircleIcon,
} from "lucide-react";
import { useState } from "react";
import type { AuditResult } from "@/lib/types";
import { cn } from "@/lib/utils";

interface EvidenceTabsProps {
  audit: AuditResult | null;
}

type TabId = "onchain" | "offchain" | "trace";

function StatusPill({
  ok,
  trueLabel,
  falseLabel,
  nullLabel = "Unknown",
}: {
  ok: boolean | null;
  trueLabel: string;
  falseLabel: string;
  nullLabel?: string;
}) {
  if (ok === null) {
    return (
      <span className="rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
        {nullLabel}
      </span>
    );
  }
  return (
    <span
      className={cn(
        "rounded px-2 py-0.5 text-xs font-medium",
        ok
          ? "bg-emerald-500/15 text-emerald-400"
          : "bg-red-500/15 text-red-400",
      )}
    >
      {ok ? trueLabel : falseLabel}
    </span>
  );
}

export function EvidenceTabs({ audit }: EvidenceTabsProps) {
  const [tab, setTab] = useState<TabId>("onchain");

  if (!audit) return null;

  const { onchainSnapshot: onchain, offchainSnapshot: offchain } = audit;

  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center gap-1.5 border-b pb-3">
        {(
          [
            { id: "onchain", label: "On-Chain RPC", icon: CpuIcon },
            { id: "offchain", label: "Firecrawl Site", icon: GlobeIcon },
            {
              id: "trace",
              label: `Findings & Trace (${audit.findings.length})`,
              icon: BotIcon,
            },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer",
                tab === item.id
                  ? "bg-primary/15 text-primary border border-primary/30"
                  : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
              )}
            >
              <Icon className="size-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {tab === "onchain" && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 text-xs">
          <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
            <span className="text-muted-foreground">Token Program</span>
            <span className="font-mono font-semibold">
              {onchain.programOwner}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
            <span className="text-muted-foreground">Supply</span>
            <span className="font-mono">
              {onchain.supplyFormatted ?? "N/A"}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
            <span className="text-muted-foreground">Mint Authority</span>
            <StatusPill
              ok={
                onchain.mintAuthorityActive === null
                  ? null
                  : !onchain.mintAuthorityActive
              }
              trueLabel="Revoked"
              falseLabel="ACTIVE RISK"
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
            <span className="text-muted-foreground">Freeze Authority</span>
            <StatusPill
              ok={
                onchain.freezeAuthorityActive === null
                  ? null
                  : !onchain.freezeAuthorityActive
              }
              trueLabel="Revoked"
              falseLabel="ACTIVE RISK"
            />
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
            <span className="text-muted-foreground">Top 1 / Top 10 Holders</span>
            <span className="font-mono">
              {onchain.top1HolderPct !== null ? `${onchain.top1HolderPct}%` : "?"}{" "}
              /{" "}
              {onchain.top10HolderPct !== null
                ? `${onchain.top10HolderPct}%`
                : "?"}
            </span>
          </div>
          <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
            <span className="text-muted-foreground">DEX Liquidity Impact</span>
            <span className="font-mono">
              {onchain.quoteAvailable
                ? `${onchain.estimatedImpactPct ?? 0}%`
                : "No route"}
            </span>
          </div>
          <div className="sm:col-span-2 flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
            <span className="text-muted-foreground">
              Token-2022 Risky Extensions
            </span>
            {onchain.riskyExtensions.length > 0 ? (
              <span className="rounded bg-red-500/15 px-2 py-0.5 font-mono text-red-400">
                {onchain.riskyExtensions.join(", ")}
              </span>
            ) : (
              <span className="text-emerald-400">None detected</span>
            )}
          </div>
        </div>
      )}

      {tab === "offchain" && (
        <div className="space-y-3 text-xs">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
              <span className="text-muted-foreground">Site Reachable</span>
              <StatusPill
                ok={offchain.siteReachable}
                trueLabel={`Yes (${offchain.pagesCrawled} page)`}
                falseLabel="Unreachable"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
              <span className="text-muted-foreground">Audit Link Verified</span>
              <StatusPill
                ok={offchain.auditLinkValid}
                trueLabel="Verified"
                falseLabel="404 / BROKEN"
                nullLabel="None linked"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
              <span className="text-muted-foreground">GitHub Repo</span>
              <StatusPill
                ok={offchain.githubReachable}
                trueLabel="Reachable"
                falseLabel="Dead / 404"
                nullLabel="None linked"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border bg-background/40 px-3 py-2.5">
              <span className="text-muted-foreground">Claimed Audit URL</span>
              {offchain.claimedAuditUrl ? (
                <a
                  href={offchain.claimedAuditUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-mono text-primary truncate max-w-[180px]"
                >
                  Link <ExternalLinkIcon className="size-3 shrink-0" />
                </a>
              ) : (
                <span className="text-muted-foreground">None</span>
              )}
            </div>
          </div>

          <div className="rounded-lg border bg-background/40 p-3 space-y-1.5">
            <div className="font-semibold text-muted-foreground uppercase tracking-wider text-[11px]">
              Extracted Website Claims (W011 Sanitized)
            </div>
            {offchain.extractedClaims.length === 0 ? (
              <p className="text-muted-foreground">
                No security claims detected on project page.
              </p>
            ) : (
              <ul className="space-y-1">
                {offchain.extractedClaims.map((claim) => (
                  <li key={claim} className="flex items-start gap-2">
                    <span className="mt-1 size-1.5 rounded-full bg-primary shrink-0" />
                    <span>{claim}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {offchain.contradictions.length > 0 && (
            <div className="rounded-lg border border-red-500/40 bg-red-500/10 p-3 space-y-1.5">
              <div className="font-semibold text-red-300 uppercase tracking-wider text-[11px]">
                Verified Marketing-vs-Chain Contradictions
              </div>
              {offchain.contradictions.map((c) => (
                <p key={c} className="text-red-200 leading-relaxed">
                  • {c}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === "trace" && (
        <div className="space-y-4">
          <div className="space-y-2">
            {audit.findings.map((finding, idx) => (
              <div
                key={`${finding.code}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-lg border bg-background/40 p-3 text-xs"
              >
                <div className="flex items-start gap-2.5">
                  {finding.severity === "critical" ? (
                    <XCircleIcon className="size-4 shrink-0 text-red-400 mt-0.5" />
                  ) : finding.severity === "warning" ? (
                    <AlertCircleIcon className="size-4 shrink-0 text-amber-400 mt-0.5" />
                  ) : (
                    <CheckCircle2Icon className="size-4 shrink-0 text-emerald-400 mt-0.5" />
                  )}
                  <div>
                    <div className="font-semibold text-foreground">
                      {finding.title}
                    </div>
                    <p className="text-muted-foreground mt-0.5">
                      {finding.detail}
                    </p>
                  </div>
                </div>
                <span
                  className={cn(
                    "font-mono font-bold shrink-0",
                    finding.scoreDelta < 0
                      ? "text-red-400"
                      : "text-emerald-400",
                  )}
                >
                  {finding.scoreDelta < 0
                    ? finding.scoreDelta
                    : `+${finding.scoreDelta}`}
                </span>
              </div>
            ))}
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              Autonomous Agent Execution Trace
            </div>
            {audit.agentTrace.map((step) => (
              <div
                key={step.id}
                className="flex items-center justify-between gap-2 rounded border bg-background/30 px-2.5 py-1.5 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono text-[11px] text-primary shrink-0">
                    [{step.tool}]
                  </span>
                  <span className="truncate text-muted-foreground">
                    {step.summary}
                  </span>
                </div>
                <span
                  className={cn(
                    "text-[10px] uppercase font-semibold shrink-0",
                    step.status === "error" && "text-red-400",
                    step.status === "warning" && "text-amber-400",
                    step.status === "completed" && "text-emerald-400",
                  )}
                >
                  {step.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
