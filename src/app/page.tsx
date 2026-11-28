"use client";

import { Share2Icon, ShieldCheckIcon, UsersIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { AuditInputBar } from "@/components/audit-input-bar";
import {
  DeveloperDiagnostics,
  type HealthDiagnostics,
} from "@/components/developer-diagnostics";
import { EvidenceTabs } from "@/components/evidence-tabs";
import { GuardedSwapPanel } from "@/components/guarded-swap-panel";
import { SocialFeedPanel } from "@/components/social-feed-panel";
import { ThreatFeed } from "@/components/threat-feed";
import { Button } from "@/components/ui/button";
import { VerdictPanel } from "@/components/verdict-panel";
import {
  VoiceCopilot,
  type VoiceIntentPayload,
} from "@/components/voice-copilot";
import { WalletButton } from "@/components/wallet-button";
import { DEMO_PRESETS, type DemoPreset } from "@/lib/demo-presets";
import { getCluster } from "@/lib/solana/rpc";
import type { AuditResult } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<"social" | "audit">("social");
  const [socialDraft, setSocialDraft] = useState<{
    mintAddress: string;
    metadataUri: string;
    trustScore: number;
    nonce: number;
  } | null>(null);

  const [mintAddress, setMintAddress] = useState("");
  const [projectUrl, setProjectUrl] = useState("");
  const [amountSol, setAmountSol] = useState("0.05");
  const [destinationAddress, setDestinationAddress] = useState("");

  const [audit, setAudit] = useState<AuditResult | null>(null);
  const [recentScans, setRecentScans] = useState<AuditResult[]>([]);
  const [auditError, setAuditError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [activeStep, setActiveStep] = useState(0);
  const [feedRefreshKey, setFeedRefreshKey] = useState(0);

  const [health, setHealth] = useState<HealthDiagnostics | null>(null);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [spokenText, setSpokenText] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  useEffect(() => {
    fetch("/api/health")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthDiagnostics | null) => {
        if (data) setHealth(data);
      })
      .catch(() => undefined);

    fetch("/api/feed", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { scans?: AuditResult[] } | null) => {
        if (data && Array.isArray(data.scans)) {
          setRecentScans(data.scans);
        }
      })
      .catch(() => undefined);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakBriefing = useCallback(
    async (text: string) => {
      if (!text.trim()) return;
      stopSpeaking();
      setSpokenText(text);
      setIsSpeaking(true);

      try {
        const res = await fetch("/api/voice/briefing", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        });

        const contentType = res.headers.get("content-type") ?? "";
        if (res.ok && contentType.includes("audio/")) {
          const blob = await res.blob();
          const url = URL.createObjectURL(blob);
          audioUrlRef.current = url;
          const audio = new Audio(url);
          audioRef.current = audio;
          audio.onended = () => {
            stopSpeaking();
          };
          audio.onerror = () => {
            stopSpeaking();
          };
          await audio.play();
          return;
        }
      } catch {
        // Fallback to Web Speech API below
      }

      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = 1.03;
        utterance.onend = () => setIsSpeaking(false);
        utterance.onerror = () => setIsSpeaking(false);
        window.speechSynthesis.speak(utterance);
      } else {
        setIsSpeaking(false);
      }
    },
    [stopSpeaking],
  );

  const runAudit = useCallback(
    async (opts?: {
      mint?: string;
      url?: string;
      presetId?: DemoPreset["id"];
    }) => {
      const targetMint = opts?.mint ?? mintAddress;
      const targetUrl = opts?.url ?? projectUrl;
      const presetId = opts?.presetId;

      if (!presetId && !targetMint.trim() && !targetUrl.trim()) return;

      setIsScanning(true);
      setAuditError(null);
      setActiveStep(0);

      const timer = setInterval(() => {
        setActiveStep((prev) => (prev < 2 ? prev + 1 : prev));
      }, 950);

      try {
        const res = await fetch("/api/analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            mintAddress: targetMint.trim() || undefined,
            projectUrl: targetUrl.trim() || undefined,
            presetId: presetId ?? undefined,
          }),
        });
        const data = (await res.json()) as AuditResult & { error?: string };
        if (!res.ok) {
          throw new Error(data.error || "Audit request failed");
        }
        setActiveStep(3);
        setAudit(data);
        setRecentScans((prev) => [data, ...prev.slice(0, 14)]);
        setFeedRefreshKey((k) => k + 1);
        void speakBriefing(data.spokenSummary);
      } catch (err) {
        setAuditError(
          err instanceof Error ? err.message : "Failed to complete audit",
        );
      } finally {
        clearInterval(timer);
        setIsScanning(false);
      }
    },
    [mintAddress, projectUrl, speakBriefing],
  );

  const handleRunPreset = useCallback(
    (presetId: DemoPreset["id"]) => {
      const preset = DEMO_PRESETS[presetId];
      setMintAddress(preset.mintAddress);
      setProjectUrl(preset.projectUrl);
      void runAudit({
        mint: preset.mintAddress,
        url: preset.projectUrl,
        presetId,
      });
    },
    [runAudit],
  );

  const handleVoiceIntent = useCallback(
    (intent: VoiceIntentPayload) => {
      if (intent.amountSol && intent.amountSol > 0) {
        setAmountSol(intent.amountSol.toString());
      }
      if (intent.destinationAddress) {
        setDestinationAddress(intent.destinationAddress);
      }
      if (intent.action === "demo_trap") {
        setActiveTab("audit");
        handleRunPreset("trap-rug-token");
        return;
      }
      if (intent.action === "demo_safe") {
        setActiveTab("audit");
        handleRunPreset("verified-safe-token");
        return;
      }
      if (intent.action === "vault_status") {
        void speakBriefing(intent.summary);
        return;
      }
      if (intent.mintAddress || intent.projectUrl) {
        const m = intent.mintAddress ?? "";
        const u = intent.projectUrl ?? "";
        setMintAddress(m);
        setProjectUrl(u);
        setActiveTab("audit");
        void runAudit({ mint: m, url: u });
      }
    },
    [handleRunPreset, runAudit, speakBriefing],
  );

  const activeCluster = health?.cluster ?? getCluster();
  const networkLabel =
    activeCluster === "mainnet-beta" ? "Solana Mainnet" : "Solana Devnet";

  return (
    <div className="min-h-screen bg-[#0B0F12] text-[#F1F5F9] pb-24 md:pb-12">
      {/* 1. Clean, Authoritative Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0B0F12]/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#11171D]">
              <ShieldCheckIcon className="size-5 text-[#00C995]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <h1 className="text-base font-semibold tracking-tight text-[#F1F5F9]">
                  AegisFi
                </h1>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#11171D] px-2.5 py-0.5 text-[11px] font-medium text-[#94A3B8]">
                  <span
                    className="size-1.5 rounded-full bg-[#00C995]"
                    aria-hidden="true"
                  />
                  {networkLabel}
                </span>
              </div>
              <p className="hidden sm:block text-xs text-[#94A3B8] truncate">
                Solana Security Intelligence &amp; On-Chain Project Feed
              </p>
            </div>
          </div>

          <WalletButton />
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl space-y-6 px-4 pt-6 sm:px-6">
        {/* Workspace Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="AegisFi Workspaces"
            className="inline-flex items-center rounded-xl border border-white/10 bg-[#11171D] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "social"}
              onClick={() => setActiveTab("social")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                activeTab === "social"
                  ? "bg-[#00C995] text-[#052018] font-semibold"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]",
              )}
            >
              <UsersIcon className="size-3.5" />
              Social Security Feed
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "audit"}
              onClick={() => setActiveTab("audit")}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer",
                activeTab === "audit"
                  ? "bg-[#00C995] text-[#052018] font-semibold"
                  : "text-[#94A3B8] hover:text-[#F1F5F9]",
              )}
            >
              <ShieldCheckIcon className="size-3.5" />
              AI Rug-Shield &amp; GuardVault
            </button>
          </div>

          {activeTab === "audit" && audit?.mintAddress && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setSocialDraft({
                  mintAddress: audit.mintAddress!,
                  metadataUri: (
                    audit.projectUrl?.trim() ||
                    `https://aegisfi.xyz/audits/${audit.scanId}`
                  ).slice(0, 200),
                  trustScore: audit.trustScore,
                  nonce: Date.now(),
                });
                setActiveTab("social");
              }}
              className="h-9 rounded-xl border-[#252E38] bg-[#11171D] text-[#00C995] hover:bg-[#172028] gap-1.5"
            >
              <Share2Icon className="size-3.5" />
              Publish Audit to Feed
            </Button>
          )}
        </div>

        {activeTab === "social" ? (
          <SocialFeedPanel
            key={socialDraft?.nonce ?? 0}
            latestAudit={audit}
            recentScans={recentScans}
            draftFromAudit={socialDraft}
            onInspectMintInAudit={(mint, url) => {
              setMintAddress(mint);
              setProjectUrl(url ?? "");
              setActiveTab("audit");
              void runAudit({ mint, url });
            }}
          />
        ) : (
          <div className="space-y-6">
            <AuditInputBar
              mintAddress={mintAddress}
              projectUrl={projectUrl}
              onMintChange={setMintAddress}
              onUrlChange={setProjectUrl}
              onRunAudit={() => runAudit()}
              onRunPreset={handleRunPreset}
              isScanning={isScanning}
              activeStep={activeStep}
            />

            {auditError && (
              <div
                role="alert"
                className="rounded-xl border border-[#F05252]/40 bg-[#F05252]/10 px-4 py-3 text-xs text-[#F1F5F9]"
              >
                {auditError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_0.9fr]">
              <div className="space-y-6">
                <VerdictPanel
                  audit={audit}
                  isScanning={isScanning}
                  isSpeaking={isSpeaking}
                  onReplayVoice={speakBriefing}
                />
                <EvidenceTabs audit={audit} />
              </div>

              <div className="space-y-6">
                <GuardedSwapPanel
                  audit={audit}
                  amountSol={amountSol}
                  onAmountSolChange={setAmountSol}
                  destinationAddress={destinationAddress}
                  onDestinationChange={setDestinationAddress}
                  onTxSuccess={() => setFeedRefreshKey((k) => k + 1)}
                />
                <VoiceCopilot
                  onVoiceIntent={handleVoiceIntent}
                  isSpeaking={isSpeaking}
                  spokenText={spokenText}
                  onStopSpeaking={stopSpeaking}
                />
                <ThreatFeed refreshKey={feedRefreshKey} />
              </div>
            </div>
          </div>
        )}

        {/* Developer Diagnostics (moved cleanly out of Header) */}
        <DeveloperDiagnostics health={health} />
      </main>
    </div>
  );
}
