"use client";

import { createClient } from "@supabase/supabase-js";
import { RadioIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ActivityFeed } from "@/components/sol/activity-feed";
import type { AuditResult } from "@/lib/types";

const SOL_ICON =
  "https://raw.githubusercontent.com/solana-labs/token-list/main/assets/mainnet/So11111111111111111111111111111111111111112/logo.png";

interface ThreatFeedProps {
  refreshKey: number;
}

export function ThreatFeed({ refreshKey }: ThreatFeedProps) {
  const [scans, setScans] = useState<AuditResult[]>([]);
  const [realtimeLive, setRealtimeLive] = useState(false);

  const loadFeed = useCallback(async () => {
    try {
      const res = await fetch("/api/feed", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as { scans?: AuditResult[] };
      if (Array.isArray(json.scans)) {
        setScans(json.scans);
      }
    } catch {
      // Ignore transient network errors
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/feed", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { scans?: AuditResult[] } | null) => {
        if (!cancelled && json && Array.isArray(json.scans)) {
          setScans(json.scans);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !anonKey) return;

    const sb = createClient(url, anonKey);
    const channel = sb
      .channel("aegisfi-threat-feed")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "scans" },
        () => {
          void loadFeed();
        },
      )
      .subscribe((status) => {
        setRealtimeLive(status === "SUBSCRIBED");
      });

    return () => {
      void sb.removeChannel(channel);
    };
  }, [loadFeed]);

  const items = scans.map((scan) => ({
    icon: SOL_ICON,
    title: `${scan.tokenSymbol} — ${scan.verdict} (${scan.trustScore}/100)`,
    description: scan.mintAddress
      ? `${scan.mintAddress.slice(0, 6)}…${scan.mintAddress.slice(-4)} · ${scan.spokenSummary}`
      : scan.spokenSummary,
    timestamp: new Date(scan.createdAt),
    value: scan.verdict,
  }));

  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
          Live Community Threat Feed
        </h3>
        <span className="inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
          <RadioIcon
            className={`size-3 ${
              realtimeLive
                ? "text-emerald-400 animate-pulse"
                : "text-muted-foreground"
            }`}
          />
          {realtimeLive ? "Supabase Realtime" : "Live Feed"}
        </span>
      </div>

      <ActivityFeed items={items} className="max-h-72 overflow-y-auto pr-1" />
    </section>
  );
}
