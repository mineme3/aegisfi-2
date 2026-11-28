"use client";

import { ChevronDownIcon, ChevronUpIcon, TerminalIcon } from "lucide-react";
import { useState } from "react";
import { AddressDisplay } from "@/components/sol/address-display";
import { Button } from "@/components/ui/button";

export interface HealthDiagnostics {
  ok: boolean;
  cluster: string;
  rpcUrl?: string;
  programId: string;
  services: {
    rpc: boolean;
    gemini: boolean;
    firecrawl: boolean;
    elevenlabs: boolean;
    supabase: boolean;
    attester: boolean;
  };
}

interface DeveloperDiagnosticsProps {
  health: HealthDiagnostics | null;
}

export function DeveloperDiagnostics({ health }: DeveloperDiagnosticsProps) {
  const [expanded, setExpanded] = useState(false);

  const serviceEntries = health
    ? ([
        ["Solana RPC", health.services.rpc],
        ["Gemini AI", health.services.gemini],
        ["Firecrawl", health.services.firecrawl],
        ["ElevenLabs", health.services.elevenlabs],
        ["Supabase", health.services.supabase],
        ["Attester Key", health.services.attester],
      ] as const)
    : [];

  const activeCount = serviceEntries.filter(([, ok]) => ok).length;

  return (
    <section
      aria-label="Developer Diagnostics"
      className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11171D]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5 text-xs text-[#94A3B8]">
          <TerminalIcon className="size-4 shrink-0 text-[#94A3B8]" />
          <span className="font-medium text-[#F1F5F9]">
            Developer Diagnostics
          </span>
          {health ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#0B0F12] px-2.5 py-0.5 font-mono text-[11px] text-[#94A3B8]">
              <span
                className={`size-1.5 rounded-full ${
                  health.services.rpc ? "bg-[#00C995]" : "bg-[#F05252]"
                }`}
              />
              {activeCount}/{serviceEntries.length} integrations active
            </span>
          ) : (
            <span className="text-[11px] text-[#94A3B8]">
              Checking infrastructure…
            </span>
          )}
        </div>

        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="h-8 shrink-0 rounded-lg text-xs text-[#94A3B8] hover:text-[#F1F5F9] gap-1.5"
        >
          {expanded ? "Hide Details" : "Inspect Infrastructure"}
          {expanded ? (
            <ChevronUpIcon className="size-3.5" />
          ) : (
            <ChevronDownIcon className="size-3.5" />
          )}
        </Button>
      </div>

      {expanded && health && (
        <div className="border-t border-white/10 px-5 py-4 sm:px-6 space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
            <div className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12] px-3.5 py-2.5">
              <div className="text-[11px] text-[#94A3B8]">Active Cluster</div>
              <div className="mt-1 truncate font-mono font-medium text-[#F1F5F9]">
                {health.cluster}
              </div>
            </div>

            <div className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12] px-3.5 py-2.5">
              <div className="text-[11px] text-[#94A3B8]">Program ID</div>
              <div className="mt-1 min-w-0">
                <AddressDisplay
                  address={health.programId}
                  truncateChars={[6, 6]}
                  explorerUrl="https://explorer.solana.com/address"
                  className="text-xs text-[#F1F5F9]"
                />
              </div>
            </div>

            <div className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12] px-3.5 py-2.5">
              <div className="text-[11px] text-[#94A3B8]">RPC Endpoint</div>
              <div
                className="mt-1 truncate font-mono text-[#F1F5F9]"
                title={health.rpcUrl ?? ""}
              >
                {health.rpcUrl ?? "Default cluster RPC"}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
            {serviceEntries.map(([label, active]) => (
              <div
                key={label}
                className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B0F12] px-3 py-2 text-xs"
              >
                <span className="truncate text-[#94A3B8]">{label}</span>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 font-mono text-[11px] font-medium ${
                    active ? "text-[#00C995]" : "text-[#94A3B8]"
                  }`}
                >
                  <span
                    className={`size-1.5 rounded-full ${
                      active ? "bg-[#00C995]" : "bg-[#252E38]"
                    }`}
                  />
                  {active ? "ON" : "OFF"}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
