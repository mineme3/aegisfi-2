"use client";

import { address, isAddress } from "@solana/kit";
import { useConnectedWallet } from "@solana/kit-plugin-wallet/react";
import {
  AlertCircleIcon,
  AlertTriangleIcon,
  CheckCircle2Icon,
  CheckIcon,
  CopyIcon,
  ExternalLinkIcon,
  EyeIcon,
  InfoIcon,
  Loader2Icon,
  PencilIcon,
  RefreshCwIcon,
  SearchCheckIcon,
  SendIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SparklesIcon,
  ThumbsUpIcon,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import { useAegisClient } from "@/components/providers";
import { AddressDisplay } from "@/components/sol/address-display";
import { TrustScoreMeter } from "@/components/sol/health-bar";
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
import { Skeleton } from "@/components/ui/skeleton";
import { DEMO_PRESETS } from "@/lib/demo-presets";
import {
  ACCOUNT_DISCRIMINATORS_B58,
  buildCreateProjectPostInstruction,
  buildReactToPostInstruction,
  buildUpdateTrustScoreInstruction,
  decodeProjectPost,
  decodeUserReaction,
  findUserReactionPda,
  getAegisProgramId,
} from "@/lib/solana/aegis-program";
import { sendInstructionsWithVersionFallback } from "@/lib/solana/client-tx";
import { getCluster } from "@/lib/solana/rpc";
import {
  clampTrustScore,
  formatMiddleAddress,
  getTrustScoreMeta,
} from "@/lib/trust-score";
import type {
  AuditResult,
  OnChainProjectPost,
  OnChainUserReaction,
  ReactionType,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const emptySubscribe = () => () => {};
const MAX_METADATA_BYTES = 200;

function decodeBase64(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function isSafeHttpUrl(value: string): boolean {
  return /^https?:\/\/\S+$/i.test(value.trim());
}

function formatUtcTimestamp(unixSeconds: number): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) return "Pending";
  return `${new Date(unixSeconds * 1000).toISOString().slice(0, 16).replace("T", " ")} UTC`;
}

function getUtf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function generatePostId(): bigint {
  return BigInt(Date.now());
}

function TrustScoreBadge({ score }: { score: number }) {
  const meta = getTrustScoreMeta(score);

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium tabular-nums",
        meta.badgeClass,
      )}
    >
      {meta.tier === "safe" ? (
        <ShieldCheckIcon className="size-3.5 shrink-0" />
      ) : meta.tier === "caution" ? (
        <AlertTriangleIcon className="size-3.5 shrink-0" />
      ) : (
        <ShieldAlertIcon className="size-3.5 shrink-0" />
      )}
      {meta.label} · {meta.score}/100
    </span>
  );
}

type FeedFilter = "all" | "safe" | "flagged";

interface SocialFeedPanelProps {
  latestAudit: AuditResult | null;
  recentScans: AuditResult[];
  draftFromAudit?: {
    mintAddress: string;
    metadataUri: string;
    trustScore: number;
    nonce: number;
  } | null;
  onInspectMintInAudit: (mintAddress: string, projectUrl?: string) => void;
}

export function SocialFeedPanel({
  latestAudit,
  recentScans,
  draftFromAudit,
  onInspectMintInAudit,
}: SocialFeedPanelProps) {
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
  const explorerSuffix = cluster === "devnet" ? "?cluster=devnet" : "";

  const [posts, setPosts] = useState<OnChainProjectPost[]>([]);
  const [myReactions, setMyReactions] = useState<
    Record<string, OnChainUserReaction>
  >({});
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FeedFilter>("all");

  // Publishing form state (validation messages only appear after interaction)
  const [tokenMintInput, setTokenMintInput] = useState(
    () => draftFromAudit?.mintAddress ?? "",
  );
  const [metadataUriInput, setMetadataUriInput] = useState(
    () => draftFromAudit?.metadataUri.slice(0, MAX_METADATA_BYTES) ?? "",
  );
  const [trustScoreInput, setTrustScoreInput] = useState(() =>
    draftFromAudit ? String(draftFromAudit.trustScore) : "85",
  );
  const [mintTouched, setMintTouched] = useState(false);
  const [uriTouched, setUriTouched] = useState(false);
  const [scoreTouched, setScoreTouched] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const [confirmPublishOpen, setConfirmPublishOpen] = useState(false);
  const [publishPhase, setPublishPhase] = useState<
    "idle" | "signing" | "confirming"
  >("idle");
  const [mintCopied, setMintCopied] = useState(false);

  // Per-post reaction & author score update state
  const [reactingKey, setReactingKey] = useState<string | null>(null);
  const [editingPostAddr, setEditingPostAddr] = useState<string | null>(null);
  const [editingScoreVal, setEditingScoreVal] = useState("80");
  const [editScoreTouched, setEditScoreTouched] = useState(false);
  const [updatingScore, setUpdatingScore] = useState(false);

  const [txStatus, setTxStatus] = useState<{
    type: "success" | "error";
    message: string;
    signature?: string;
    txVersion?: string;
  } | null>(null);

  const fetchFeedSnapshot = useCallback(async () => {
    const rawAccounts = await client.rpc
      .getProgramAccounts(programId, {
        encoding: "base64",
        filters: [
          {
            memcmp: {
              offset: 0n,
              bytes: ACCOUNT_DISCRIMINATORS_B58.projectPost as never,
              encoding: "base58",
            },
          },
        ],
      })
      .send();

    const decoded: OnChainProjectPost[] = [];
    for (const entry of rawAccounts) {
      const b64 = entry.account.data[0];
      if (typeof b64 !== "string") continue;
      const post = decodeProjectPost(entry.pubkey, decodeBase64(b64));
      if (post) decoded.push(post);
    }

    decoded.sort((a, b) => b.createdAt - a.createdAt || b.postId - a.postId);

    const nextReactions: Record<string, OnChainUserReaction> = {};
    if (connected && decoded.length > 0) {
      const reactor = address(connected.account.address);
      const reactionPdas = await Promise.all(
        decoded.map((p) =>
          findUserReactionPda(address(p.address), reactor, programId),
        ),
      );

      const chunkSize = 50;
      for (let i = 0; i < reactionPdas.length; i += chunkSize) {
        const chunkPdas = reactionPdas.slice(i, i + chunkSize);
        const chunkPosts = decoded.slice(i, i + chunkSize);
        const multi = await client.rpc
          .getMultipleAccounts(chunkPdas, { encoding: "base64" })
          .send();
        multi.value.forEach((acc, idx) => {
          if (!acc || typeof acc.data[0] !== "string") return;
          const pda = chunkPdas[idx];
          const parsed = decodeUserReaction(pda, decodeBase64(acc.data[0]));
          if (parsed) {
            nextReactions[chunkPosts[idx].address] = parsed;
          }
        });
      }
    }

    return { decoded, nextReactions };
  }, [client, connected, programId]);

  const loadPosts = useCallback(async () => {
    setLoadingFeed(true);
    setFeedError(null);
    try {
      const snap = await fetchFeedSnapshot();
      setPosts(snap.decoded);
      setMyReactions(snap.nextReactions);
    } catch (err) {
      setFeedError(
        err instanceof Error
          ? err.message
          : "Failed to load ProjectPost accounts from RPC",
      );
    } finally {
      setLoadingFeed(false);
    }
  }, [fetchFeedSnapshot]);

  useEffect(() => {
    let cancelled = false;
    fetchFeedSnapshot()
      .then((snap) => {
        if (cancelled) return;
        setPosts(snap.decoded);
        setMyReactions(snap.nextReactions);
        setFeedError(null);
        setLoadingFeed(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setFeedError(
          err instanceof Error
            ? err.message
            : "Failed to load ProjectPost accounts from RPC",
        );
        setLoadingFeed(false);
      });
    return () => {
      cancelled = true;
    };
  }, [fetchFeedSnapshot]);

  // Map known mint addresses from real scan history & built-in presets
  const tokenDirectory = useMemo(() => {
    const map = new Map<string, { name: string; symbol: string }>();
    for (const preset of Object.values(DEMO_PRESETS)) {
      map.set(preset.mintAddress, {
        name: preset.tokenName,
        symbol: preset.tokenSymbol,
      });
    }
    for (const scan of recentScans) {
      if (scan.mintAddress && scan.tokenSymbol) {
        map.set(scan.mintAddress, {
          name: scan.tokenName || scan.tokenSymbol,
          symbol: scan.tokenSymbol,
        });
      }
    }
    if (latestAudit?.mintAddress) {
      map.set(latestAudit.mintAddress, {
        name: latestAudit.tokenName || latestAudit.tokenSymbol,
        symbol: latestAudit.tokenSymbol,
      });
    }
    return map;
  }, [latestAudit, recentScans]);

  // Validation logic (gated on interaction)
  const trimmedMint = tokenMintInput.trim();
  const trimmedUri = metadataUriInput.trim();
  const uriBytes = getUtf8ByteLength(trimmedUri);
  const parsedScore = Number.parseInt(trustScoreInput, 10);

  const mintError =
    !trimmedMint
      ? "Token mint address is required."
      : !isAddress(trimmedMint)
        ? "Enter a valid base58 Solana mint address."
        : null;

  const uriError =
    !trimmedUri
      ? "Metadata URI or listing reference is required."
      : uriBytes > MAX_METADATA_BYTES
        ? `Metadata URI exceeds the ${MAX_METADATA_BYTES}-byte on-chain limit (${uriBytes} bytes).`
        : null;

  const scoreError =
    Number.isNaN(parsedScore) || parsedScore < 0 || parsedScore > 100
      ? "Trust score must be an integer between 0 and 100."
      : null;

  const showMintError = (mintTouched || submitAttempted) && Boolean(mintError);
  const showUriError = (uriTouched || submitAttempted) && Boolean(uriError);
  const showScoreError =
    (scoreTouched || submitAttempted) && Boolean(scoreError);

  const clampedScore = Number.isNaN(parsedScore)
    ? 50
    : clampTrustScore(parsedScore);
  const draftClassification = getTrustScoreMeta(clampedScore);

  const handleCopyMintInput = async () => {
    if (!trimmedMint) return;
    try {
      await navigator.clipboard.writeText(trimmedMint);
      setMintCopied(true);
      setTimeout(() => setMintCopied(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const fillFromLatestAudit = () => {
    if (!latestAudit?.mintAddress) return;
    setTokenMintInput(latestAudit.mintAddress);
    const candidateUri =
      latestAudit.projectUrl?.trim() ||
      `https://aegisfi.xyz/audits/${latestAudit.scanId}`;
    setMetadataUriInput(candidateUri.slice(0, MAX_METADATA_BYTES));
    setTrustScoreInput(String(latestAudit.trustScore));
    setMintTouched(false);
    setUriTouched(false);
    setScoreTouched(false);
    setSubmitAttempted(false);
  };

  const fillDemoPost = (preset: "verified-safe-token" | "trap-rug-token") => {
    const p = DEMO_PRESETS[preset];
    setTokenMintInput(p.mintAddress);
    setMetadataUriInput(p.projectUrl);
    setTrustScoreInput(preset === "verified-safe-token" ? "91" : "14");
    setMintTouched(false);
    setUriTouched(false);
    setScoreTouched(false);
    setSubmitAttempted(false);
  };

  const handleRequestPublish = (e?: React.FormEvent) => {
    e?.preventDefault();
    setSubmitAttempted(true);
    setTxStatus(null);
    if (mintError || uriError || scoreError || !connected) {
      return;
    }
    setConfirmPublishOpen(true);
  };

  const handleConfirmPublish = async () => {
    if (!connected || mintError || uriError || scoreError) return;
    setPublishPhase("signing");
    setTxStatus(null);
    try {
      const postId = generatePostId();
      const ix = await buildCreateProjectPostInstruction({
        author: address(connected.account.address),
        postId,
        tokenMint: address(trimmedMint),
        metadataUri: trimmedUri,
        trustScore: parsedScore,
        programId,
      });
      setPublishPhase("confirming");
      const res = await sendInstructionsWithVersionFallback(client, [ix]);
      setConfirmPublishOpen(false);
      setTxStatus({
        type: "success",
        message: `ProjectPost #${postId.toString()} confirmed on ${cluster}.`,
        signature: res.signature,
        txVersion: res.txVersionUsed,
      });
      setTokenMintInput("");
      setMetadataUriInput("");
      setMintTouched(false);
      setUriTouched(false);
      setScoreTouched(false);
      setSubmitAttempted(false);
      await loadPosts();
    } catch (err) {
      setConfirmPublishOpen(false);
      setTxStatus({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Transaction rejected or failed during confirmation.",
      });
    } finally {
      setPublishPhase("idle");
    }
  };

  const handleReact = async (
    post: OnChainProjectPost,
    reactionType: ReactionType,
  ) => {
    if (!connected) return;
    const key = `${post.address}:${reactionType}`;
    setReactingKey(key);
    setTxStatus(null);
    try {
      const ix = await buildReactToPostInstruction({
        reactor: address(connected.account.address),
        post: address(post.address),
        reactionType,
        programId,
      });
      const res = await sendInstructionsWithVersionFallback(client, [ix]);
      setTxStatus({
        type: "success",
        message:
          reactionType === 1
            ? "Safe / Bullish vote recorded in UserReaction PDA."
            : "Rug Warning flag recorded in UserReaction PDA.",
        signature: res.signature,
        txVersion: res.txVersionUsed,
      });
      await loadPosts();
    } catch (err) {
      setTxStatus({
        type: "error",
        message:
          err instanceof Error
            ? err.message
            : "Failed to record reaction (one reaction per wallet per post).",
      });
    } finally {
      setReactingKey(null);
    }
  };

  const handleUpdateScore = async (post: OnChainProjectPost) => {
    if (!connected) return;
    setEditScoreTouched(true);
    const nextScore = Number.parseInt(editingScoreVal, 10);
    if (Number.isNaN(nextScore) || nextScore < 0 || nextScore > 100) {
      return;
    }

    setUpdatingScore(true);
    setTxStatus(null);
    try {
      const ix = await buildUpdateTrustScoreInstruction({
        author: address(connected.account.address),
        post: address(post.address),
        newScore: nextScore,
        programId,
      });
      const res = await sendInstructionsWithVersionFallback(client, [ix]);
      setTxStatus({
        type: "success",
        message: `Updated ProjectPost trust score to ${nextScore}/100.`,
        signature: res.signature,
        txVersion: res.txVersionUsed,
      });
      setEditingPostAddr(null);
      setEditScoreTouched(false);
      await loadPosts();
    } catch (err) {
      setTxStatus({
        type: "error",
        message:
          err instanceof Error ? err.message : "Failed to update trust score.",
      });
    } finally {
      setUpdatingScore(false);
    }
  };

  // Real metrics derived strictly from decoded on-chain ProjectPost accounts
  const overviewMetrics = useMemo(() => {
    const tracked = posts.length;
    const safe = posts.filter((p) => p.trustScore >= 70).length;
    const flagged = posts.filter(
      (p) => p.trustScore < 40 || p.rugFlags > 0,
    ).length;
    const totalReactions = posts.reduce(
      (sum, p) => sum + p.bullishVotes + p.rugFlags,
      0,
    );
    return { tracked, safe, flagged, totalReactions };
  }, [posts]);

  const filteredPosts = useMemo(() => {
    if (filter === "safe") {
      return posts.filter((p) => p.trustScore >= 70);
    }
    if (filter === "flagged") {
      return posts.filter((p) => p.rugFlags > 0 || p.trustScore < 40);
    }
    return posts;
  }, [filter, posts]);

  const isInitialLoading = loadingFeed && posts.length === 0;
  const editScoreNum = Number.parseInt(editingScoreVal, 10);
  const editScoreInvalid =
    Number.isNaN(editScoreNum) || editScoreNum < 0 || editScoreNum > 100;
  const draftTokenInfo =
    trimmedMint && !mintError ? tokenDirectory.get(trimmedMint) : undefined;

  return (
    <div className="mx-auto w-full max-w-7xl min-w-0 space-y-6">
      {/* 2. Security Overview Strip (real on-chain metrics only) */}
      <section aria-label="Security Overview" className="w-full min-w-0">
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11171D] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#94A3B8]">
                Tracked Projects
              </span>
              <span className="shrink-0 rounded-lg border border-white/10 bg-[#0B0F12] px-2 py-0.5 font-mono text-[11px] text-[#94A3B8]">
                On-Chain
              </span>
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-semibold tracking-tight text-[#F1F5F9] tabular-nums">
                {isInitialLoading ? "—" : overviewMetrics.tracked}
              </span>
              <span className="truncate text-xs text-[#94A3B8]">
                {isInitialLoading
                  ? "Syncing RPC…"
                  : `${overviewMetrics.totalReactions} community votes`}
              </span>
            </div>
          </div>

          <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11171D] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#94A3B8]">
                Safe Projects
              </span>
              <ShieldCheckIcon className="size-4 shrink-0 text-[#00C995]" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-semibold tracking-tight text-[#00C995] tabular-nums">
                {isInitialLoading ? "—" : overviewMetrics.safe}
              </span>
              <span className="truncate text-xs text-[#94A3B8]">
                Trust Score 70–100
              </span>
            </div>
          </div>

          <div className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11171D] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-medium text-[#94A3B8]">
                Flagged Projects
              </span>
              <ShieldAlertIcon className="size-4 shrink-0 text-[#F05252]" />
            </div>
            <div className="mt-2.5 flex items-baseline justify-between gap-2">
              <span className="text-2xl font-semibold tracking-tight text-[#F05252] tabular-nums">
                {isInitialLoading ? "—" : overviewMetrics.flagged}
              </span>
              <span className="truncate text-xs text-[#94A3B8]">
                Score 0–39 or rug flags
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-column responsive layout */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] items-start">
        {/* 3. Publishing Interface */}
        <section
          aria-labelledby="publish-heading"
          className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11171D] p-5 sm:p-6 space-y-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="publish-heading"
                className="text-base font-semibold tracking-tight text-[#F1F5F9]"
              >
                Publish Token Listing
              </h2>
              <p className="mt-1 text-xs text-[#94A3B8] leading-relaxed">
                Create an immutable{" "}
                <code className="font-mono text-[#F1F5F9]">ProjectPost</code> PDA
                on Solana for community safety review.
              </p>
            </div>
            <span className="shrink-0 rounded-lg border border-white/10 bg-[#0B0F12] px-2.5 py-1 font-mono text-[11px] text-[#94A3B8]">
              {cluster}
            </span>
          </div>

          <form
            onSubmit={handleRequestPublish}
            noValidate
            className="w-full max-w-full min-w-0 space-y-4"
          >
            {/* Group 1: Token Identity */}
            <fieldset className="w-full max-w-full min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12]/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  1. Token Identity
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {latestAudit?.mintAddress && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="xs"
                      onClick={fillFromLatestAudit}
                      className="h-7 rounded-lg border border-[#00C995]/20 bg-[#172028] px-2.5 text-[11px] text-[#00C995] hover:bg-[#1B252E] gap-1"
                    >
                      <SparklesIcon className="size-3 shrink-0" />
                      Latest Audit ({latestAudit.tokenSymbol})
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => fillDemoPost("verified-safe-token")}
                    className="h-7 rounded-lg border-white/10 bg-[#11171D] px-2.5 text-[11px] text-[#94A3B8] hover:text-[#F1F5F9]"
                  >
                    Prefill WSOL
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    onClick={() => fillDemoPost("trap-rug-token")}
                    className="h-7 rounded-lg border-[#F05252]/30 bg-[#F05252]/10 px-2.5 text-[11px] text-[#F05252] hover:bg-[#F05252]/20"
                  >
                    Prefill Risky Mint
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 min-w-0">
                <label
                  htmlFor="publish-token-mint"
                  className="text-xs font-medium text-[#F1F5F9]"
                >
                  Solana Mint Address
                </label>
                {trimmedMint && (
                  <span
                    title={trimmedMint}
                    className="max-w-full truncate rounded-md border border-white/10 bg-[#11171D] px-2 py-0.5 font-mono text-[11px] text-[#94A3B8]"
                  >
                    {formatMiddleAddress(trimmedMint, 4, 4)}
                  </span>
                )}
              </div>

              <div className="relative w-full max-w-full min-w-0 overflow-hidden">
                <Input
                  id="publish-token-mint"
                  value={tokenMintInput}
                  onChange={(e) => setTokenMintInput(e.target.value)}
                  onBlur={() => setMintTouched(true)}
                  placeholder="So11111111111111111111111111111111111111112"
                  aria-invalid={showMintError}
                  className="h-10 w-full max-w-full min-w-0 overflow-x-auto rounded-xl border-white/10 bg-[#11171D] px-3 pr-10 font-mono text-xs text-[#F1F5F9] placeholder:text-[#94A3B8]/50"
                />
                {trimmedMint && (
                  <button
                    type="button"
                    onClick={handleCopyMintInput}
                    aria-label="Copy token mint address"
                    title="Copy mint address"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-[#94A3B8] hover:bg-[#172028] hover:text-[#F1F5F9] transition-colors cursor-pointer"
                  >
                    {mintCopied ? (
                      <CheckIcon className="size-3.5 text-[#00C995]" />
                    ) : (
                      <CopyIcon className="size-3.5" />
                    )}
                  </button>
                )}
              </div>

              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                SPL Token or Token-2022 mint pubkey to link with this post.
              </p>
              {showMintError && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs text-[#F05252]"
                >
                  <AlertCircleIcon className="size-3.5 shrink-0" />
                  {mintError}
                </p>
              )}
            </fieldset>

            {/* Group 2: Metadata & Reference */}
            <fieldset className="w-full max-w-full min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12]/70 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  2. Metadata Reference
                </span>
                <span
                  className={cn(
                    "shrink-0 font-mono text-[11px] tabular-nums",
                    uriBytes > MAX_METADATA_BYTES
                      ? "text-[#F05252]"
                      : "text-[#94A3B8]",
                  )}
                >
                  {uriBytes}/{MAX_METADATA_BYTES} bytes
                </span>
              </div>

              <label
                htmlFor="publish-metadata-uri"
                className="block text-xs font-medium text-[#F1F5F9]"
              >
                Metadata URI or Summary
              </label>
              <Input
                id="publish-metadata-uri"
                value={metadataUriInput}
                onChange={(e) => setMetadataUriInput(e.target.value)}
                onBlur={() => setUriTouched(true)}
                placeholder="https://arweave.net/project-manifest.json"
                aria-invalid={showUriError}
                className="h-10 w-full max-w-full min-w-0 overflow-x-auto rounded-xl border-white/10 bg-[#11171D] px-3 text-xs text-[#F1F5F9] placeholder:text-[#94A3B8]/50"
              />
              <p className="text-[11px] text-[#94A3B8] leading-relaxed">
                Off-chain JSON URI, project site, or brief audit note stored
                on-chain (max {MAX_METADATA_BYTES} UTF-8 bytes).
              </p>
              {showUriError && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs text-[#F05252]"
                >
                  <AlertCircleIcon className="size-3.5 shrink-0" />
                  {uriError}
                </p>
              )}
            </fieldset>

            {/* Group 3: Trust Score Snapshot */}
            <fieldset className="w-full max-w-full min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12]/70 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  3. Trust Score Snapshot
                </span>
                <TrustScoreBadge score={clampedScore} />
              </div>

              <label
                htmlFor="publish-trust-score"
                className="block text-xs font-medium text-[#F1F5F9]"
              >
                Initial Safety Score (0–100)
              </label>

              <div className="flex w-full min-w-0 items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={clampedScore}
                  onChange={(e) => {
                    setScoreTouched(true);
                    setTrustScoreInput(e.target.value);
                  }}
                  style={{ accentColor: draftClassification.accentHex }}
                  className="w-full min-w-0 flex-1 cursor-pointer"
                  aria-label="Trust Score Slider"
                />
                <Input
                  id="publish-trust-score"
                  type="number"
                  min={0}
                  max={100}
                  value={trustScoreInput}
                  onChange={(e) => {
                    setScoreTouched(true);
                    setTrustScoreInput(e.target.value);
                  }}
                  onBlur={() => setScoreTouched(true)}
                  aria-invalid={showScoreError}
                  className="h-9 w-20 shrink-0 rounded-xl border-white/10 bg-[#11171D] font-mono text-xs text-center text-[#F1F5F9] tabular-nums"
                />
              </div>

              <TrustScoreMeter
                score={clampedScore}
                showReadout={false}
                showLegend
              />

              <div className="flex items-start gap-2 rounded-lg border border-white/10 bg-[#11171D] p-2.5 text-[11px] text-[#94A3B8] leading-relaxed">
                <InfoIcon className="size-3.5 shrink-0 text-[#00C995] mt-0.5" />
                <span>
                  Represents the initial AegisFi audit rating stored on-chain.
                  Authors can update this score later; the community validates
                  it independently via Bullish or Rug reactions.
                </span>
              </div>

              {showScoreError && (
                <p
                  role="alert"
                  className="flex items-center gap-1.5 text-xs text-[#F05252]"
                >
                  <AlertCircleIcon className="size-3.5 shrink-0" />
                  {scoreError}
                </p>
              )}
            </fieldset>

            <Button
              type="submit"
              disabled={!connected || publishPhase !== "idle"}
              className="h-10 w-full rounded-xl bg-[#00C995] text-[#052018] hover:bg-[#00b585] font-semibold gap-2"
            >
              {publishPhase !== "idle" ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  {publishPhase === "signing"
                    ? "Awaiting Wallet Signature…"
                    : "Confirming on Solana…"}
                </>
              ) : !connected ? (
                "Connect Wallet to Publish"
              ) : (
                <>
                  <SendIcon className="size-4" />
                  Review &amp; Publish On-Chain
                </>
              )}
            </Button>
          </form>

          {txStatus && (
            <div
              role="status"
              className={cn(
                "w-full max-w-full min-w-0 overflow-hidden rounded-xl border p-3.5 text-xs space-y-1.5",
                txStatus.type === "success"
                  ? "border-[#00C995]/30 bg-[#00C995]/10 text-[#F1F5F9]"
                  : "border-[#F05252]/40 bg-[#F05252]/10 text-[#F1F5F9]",
              )}
            >
              <div className="flex items-start justify-between gap-2 min-w-0">
                <span className="flex min-w-0 items-start gap-1.5 font-medium break-words">
                  {txStatus.type === "success" ? (
                    <CheckCircle2Icon className="size-4 text-[#00C995] shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircleIcon className="size-4 text-[#F05252] shrink-0 mt-0.5" />
                  )}
                  <span className="min-w-0 break-words">{txStatus.message}</span>
                </span>
                {txStatus.txVersion && (
                  <span className="shrink-0 rounded-md border border-white/10 bg-[#0B0F12] px-1.5 py-0.5 font-mono text-[10px] uppercase text-[#94A3B8]">
                    {txStatus.txVersion}
                  </span>
                )}
              </div>
              {txStatus.signature && (
                <a
                  href={`https://explorer.solana.com/tx/${txStatus.signature}${explorerSuffix}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex max-w-full items-center gap-1 font-mono text-[11px] text-[#00C995] hover:underline underline-offset-2 truncate"
                >
                  Explorer Tx: {formatMiddleAddress(txStatus.signature, 10, 8)}
                  <ExternalLinkIcon className="size-3 shrink-0" />
                </a>
              )}
            </div>
          )}
        </section>

        {/* Right column: Live Listing Preview + On-Chain Project Feed */}
        <div className="w-full max-w-full min-w-0 space-y-6">
          {/* Live Preview Card */}
          <section
            aria-label="Live Listing Preview"
            className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11171D] p-5 sm:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <EyeIcon className="size-4 shrink-0 text-[#00C995]" />
                <h2 className="text-base font-semibold tracking-tight text-[#F1F5F9]">
                  Live Listing Preview
                </h2>
              </div>
              <span className="shrink-0 rounded-full border border-white/10 bg-[#0B0F12] px-2.5 py-0.5 font-mono text-[11px] text-[#94A3B8]">
                Draft · Unsubmitted
              </span>
            </div>

            <article className="w-full max-w-full min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12] p-4 sm:p-5 space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-[#F1F5F9] truncate">
                      {draftTokenInfo?.name ?? "Solana Token Listing"}
                    </h3>
                    {draftTokenInfo && (
                      <span className="rounded-md border border-white/10 bg-[#11171D] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#94A3B8]">
                        {draftTokenInfo.symbol}
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-[#94A3B8]">
                      #preview
                    </span>
                  </div>
                  <div className="flex min-w-0 items-center gap-2 text-xs text-[#94A3B8]">
                    <span className="shrink-0">Mint:</span>
                    {trimmedMint ? (
                      <AddressDisplay
                        address={trimmedMint}
                        truncateChars={[4, 4]}
                        explorerUrl={
                          !mintError
                            ? "https://explorer.solana.com/address"
                            : undefined
                        }
                        className="text-xs"
                      />
                    ) : (
                      <span className="font-mono text-xs text-[#94A3B8]/60">
                        So11...1112
                      </span>
                    )}
                  </div>
                </div>

                <TrustScoreBadge score={clampedScore} />
              </div>

              <TrustScoreMeter
                score={clampedScore}
                label="Trust Score"
                showReadout
                showLegend={false}
              />

              <div className="w-full max-w-full min-w-0 overflow-hidden rounded-lg border border-white/10 bg-[#11171D] px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2 text-[11px] text-[#94A3B8] mb-1">
                  <span>Metadata Reference</span>
                  <span className="font-mono tabular-nums">
                    {uriBytes}/{MAX_METADATA_BYTES} bytes
                  </span>
                </div>
                {trimmedUri ? (
                  isSafeHttpUrl(trimmedUri) ? (
                    <a
                      href={trimmedUri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1.5 text-[#00C995] hover:underline underline-offset-2 break-all"
                    >
                      <span className="min-w-0 break-all">{trimmedUri}</span>
                      <ExternalLinkIcon className="size-3 shrink-0" />
                    </a>
                  ) : (
                    <p className="font-mono text-[#F1F5F9] break-all">
                      {trimmedUri}
                    </p>
                  )
                ) : (
                  <p className="font-mono text-[#94A3B8]/60 truncate">
                    https://arweave.net/project-manifest.json
                  </p>
                )}
              </div>
            </article>
          </section>

          {/* 4. On-Chain Project Feed */}
          <section
            aria-labelledby="feed-heading"
            className="w-full max-w-full min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#11171D] p-5 sm:p-6 space-y-5"
          >
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h2
                  id="feed-heading"
                  className="text-base font-semibold tracking-tight text-[#F1F5F9]"
                >
                  On-Chain Project Feed
                </h2>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Verified token listings decoded directly from{" "}
                  <code className="font-mono text-[#F1F5F9]">ProjectPost</code>{" "}
                  PDAs.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div
                  role="tablist"
                  aria-label="Filter projects by risk status"
                  className="inline-flex items-center rounded-xl border border-white/10 bg-[#0B0F12] p-1"
                >
                  {(
                    [
                      ["all", `All (${overviewMetrics.tracked})`],
                      ["safe", `Safe (${overviewMetrics.safe})`],
                      ["flagged", `Flagged (${overviewMetrics.flagged})`],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={filter === id}
                      onClick={() => setFilter(id)}
                      className={cn(
                        "h-7 rounded-lg px-2.5 text-xs font-medium transition-colors cursor-pointer",
                        filter === id
                          ? "bg-[#172028] text-[#F1F5F9]"
                          : "text-[#94A3B8] hover:text-[#F1F5F9]",
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => loadPosts()}
                  disabled={loadingFeed}
                  className="h-9 rounded-xl border-white/10 bg-[#0B0F12] text-[#94A3B8] hover:text-[#F1F5F9] gap-1.5"
                >
                  <RefreshCwIcon
                    className={cn("size-3.5", loadingFeed && "animate-spin")}
                  />
                  Refresh
                </Button>
              </div>
            </div>

            {feedError && (
              <div
                role="alert"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F05252]/40 bg-[#F05252]/10 p-4 text-xs"
              >
                <div className="flex min-w-0 items-start gap-2.5 text-[#F1F5F9]">
                  <AlertCircleIcon className="size-4 text-[#F05252] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="font-medium">
                      Unable to load on-chain feed
                    </div>
                    <p className="text-[#94A3B8] mt-0.5 break-words">
                      {feedError}
                    </p>
                  </div>
                </div>
                <Button
                  type="button"
                  size="xs"
                  variant="outline"
                  onClick={() => loadPosts()}
                  className="h-8 border-[#F05252]/40 text-[#F1F5F9] hover:bg-[#F05252]/20"
                >
                  Retry
                </Button>
              </div>
            )}

            {isInitialLoading ? (
              <div
                className="space-y-3.5"
                aria-busy="true"
                aria-label="Loading posts"
              >
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-white/10 bg-[#0B0F12] p-4 sm:p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <Skeleton className="h-5 w-40 bg-[#172028]" />
                      <Skeleton className="h-6 w-24 rounded-full bg-[#172028]" />
                    </div>
                    <Skeleton className="h-4 w-3/4 bg-[#172028]" />
                    <Skeleton className="h-2.5 w-full bg-[#172028]" />
                    <div className="flex gap-2 pt-1">
                      <Skeleton className="h-8 w-28 rounded-lg bg-[#172028]" />
                      <Skeleton className="h-8 w-28 rounded-lg bg-[#172028]" />
                    </div>
                  </div>
                ))}
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="rounded-xl border border-dashed border-white/10 bg-[#0B0F12]/60 p-8 text-center space-y-3">
                <ShieldCheckIcon className="mx-auto size-8 text-[#94A3B8]" />
                <div>
                  <p className="text-sm font-medium text-[#F1F5F9]">
                    {posts.length === 0
                      ? `No on-chain listings found on ${cluster}`
                      : "No listings match this filter"}
                  </p>
                  <p className="mt-1 text-xs text-[#94A3B8] max-w-md mx-auto leading-relaxed">
                    {posts.length === 0
                      ? "Connect a wallet and publish the first ProjectPost listing to establish an immutable on-chain safety record."
                      : "Switch back to All to inspect every on-chain ProjectPost account."}
                  </p>
                </div>
                {posts.length > 0 && filter !== "all" && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setFilter("all")}
                    className="h-8 rounded-xl border-white/10 bg-[#11171D]"
                  >
                    Show All Projects
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredPosts.map((post) => {
                  const myReaction = myReactions[post.address];
                  const isAuthor = connected?.account.address === post.author;
                  const safeUrl = isSafeHttpUrl(post.metadataUri);
                  const tokenInfo = tokenDirectory.get(post.tokenMint);

                  return (
                    <article
                      key={post.address}
                      className="w-full max-w-full min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12] p-4 sm:p-5 space-y-3.5 transition-colors hover:border-white/20"
                    >
                      {/* Top row: Token identity + Risk Classification */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-semibold text-[#F1F5F9] truncate">
                              {tokenInfo
                                ? tokenInfo.name
                                : "Solana Token Listing"}
                            </h3>
                            {tokenInfo && (
                              <span className="rounded-md border border-white/10 bg-[#11171D] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[#94A3B8]">
                                {tokenInfo.symbol}
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-[#94A3B8]">
                              #{post.postId}
                            </span>
                          </div>
                          <div className="flex min-w-0 items-center gap-2 text-xs text-[#94A3B8]">
                            <span className="shrink-0">Mint:</span>
                            <AddressDisplay
                              address={post.tokenMint}
                              truncateChars={[4, 4]}
                              explorerUrl="https://explorer.solana.com/address"
                              className="text-xs"
                            />
                          </div>
                        </div>

                        <TrustScoreBadge score={post.trustScore} />
                      </div>

                      {/* Unified Trust Score Meter & Metadata URI */}
                      <div className="space-y-3">
                        <TrustScoreMeter
                          score={post.trustScore}
                          label="Trust Score"
                          showReadout
                          showLegend={false}
                        />

                        <div className="w-full max-w-full min-w-0 overflow-hidden rounded-lg border border-white/10 bg-[#11171D] px-3 py-2 text-xs">
                          {safeUrl ? (
                            <a
                              href={post.metadataUri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex max-w-full items-center gap-1.5 text-[#00C995] hover:underline underline-offset-2 break-all"
                            >
                              <span className="min-w-0 break-all">
                                {post.metadataUri}
                              </span>
                              <ExternalLinkIcon className="size-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="font-mono text-[#F1F5F9] break-all">
                              {post.metadataUri}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* On-chain provenance row */}
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#94A3B8]">
                        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1">
                          <span className="inline-flex min-w-0 items-center gap-1">
                            Author:
                            <AddressDisplay
                              address={post.author}
                              truncateChars={[4, 4]}
                              explorerUrl="https://explorer.solana.com/address"
                              className="text-[11px]"
                            />
                          </span>
                          <span className="inline-flex min-w-0 items-center gap-1">
                            Post PDA:
                            <AddressDisplay
                              address={post.address}
                              truncateChars={[4, 4]}
                              explorerUrl="https://explorer.solana.com/address"
                              className="text-[11px]"
                            />
                          </span>
                        </div>
                        <span className="shrink-0 font-mono">
                          {formatUtcTimestamp(post.createdAt)}
                        </span>
                      </div>

                      {/* Author inline trust score update */}
                      {isAuthor && editingPostAddr === post.address && (
                        <div className="rounded-xl border border-white/10 bg-[#11171D] p-3 space-y-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              htmlFor={`edit-score-${post.address}`}
                              className="text-xs text-[#94A3B8]"
                            >
                              Update Score (0–100):
                            </label>
                            <Input
                              id={`edit-score-${post.address}`}
                              type="number"
                              min={0}
                              max={100}
                              value={editingScoreVal}
                              onChange={(e) => {
                                setEditScoreTouched(true);
                                setEditingScoreVal(e.target.value);
                              }}
                              aria-invalid={
                                editScoreTouched && editScoreInvalid
                              }
                              className="h-8 w-20 rounded-lg border-white/10 bg-[#0B0F12] font-mono text-xs tabular-nums"
                            />
                            <Button
                              type="button"
                              size="sm"
                              disabled={updatingScore || editScoreInvalid}
                              onClick={() => handleUpdateScore(post)}
                              className="h-8 rounded-lg bg-[#00C995] px-3 text-xs font-semibold text-[#052018] hover:bg-[#00b585]"
                            >
                              {updatingScore ? "Confirming…" : "Save On-Chain"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingPostAddr(null);
                                setEditScoreTouched(false);
                              }}
                              className="h-8 rounded-lg px-2.5 text-xs text-[#94A3B8]"
                            >
                              Cancel
                            </Button>
                          </div>
                          {editScoreTouched && editScoreInvalid && (
                            <p className="text-xs text-[#F05252]">
                              Enter a score between 0 and 100.
                            </p>
                          )}
                        </div>
                      )}

                      {/* Action footer */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-white/10">
                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={
                              !connected ||
                              Boolean(myReaction) ||
                              reactingKey !== null
                            }
                            onClick={() => handleReact(post, 1)}
                            aria-pressed={myReaction?.reactionType === 1}
                            className={cn(
                              "h-8 rounded-lg border-white/10 bg-[#11171D] px-3 gap-1.5 text-xs",
                              myReaction?.reactionType === 1 &&
                                "border-[#00C995]/50 bg-[#00C995]/10 text-[#00C995]",
                            )}
                          >
                            {reactingKey === `${post.address}:1` ? (
                              <Loader2Icon className="size-3.5 animate-spin" />
                            ) : (
                              <ThumbsUpIcon className="size-3.5 text-[#00C995]" />
                            )}
                            <span>Bullish</span>
                            <span className="font-mono text-[#00C995] tabular-nums">
                              {post.bullishVotes}
                            </span>
                          </Button>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={
                              !connected ||
                              Boolean(myReaction) ||
                              reactingKey !== null
                            }
                            onClick={() => handleReact(post, 2)}
                            aria-pressed={myReaction?.reactionType === 2}
                            className={cn(
                              "h-8 rounded-lg border-white/10 bg-[#11171D] px-3 gap-1.5 text-xs",
                              myReaction?.reactionType === 2 &&
                                "border-[#F05252]/50 bg-[#F05252]/10 text-[#F05252]",
                            )}
                          >
                            {reactingKey === `${post.address}:2` ? (
                              <Loader2Icon className="size-3.5 animate-spin" />
                            ) : (
                              <ShieldAlertIcon className="size-3.5 text-[#F05252]" />
                            )}
                            <span>Rug Flag</span>
                            <span className="font-mono text-[#F05252] tabular-nums">
                              {post.rugFlags}
                            </span>
                          </Button>

                          {myReaction && (
                            <span className="text-[11px] font-medium text-[#94A3B8]">
                              {myReaction.reactionType === 1
                                ? "Voted Safe"
                                : "Flagged Rug"}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {isAuthor && editingPostAddr !== post.address && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingPostAddr(post.address);
                                setEditingScoreVal(String(post.trustScore));
                                setEditScoreTouched(false);
                              }}
                              className="h-8 rounded-lg px-2.5 text-xs text-[#94A3B8] hover:text-[#F1F5F9] gap-1.5"
                            >
                              <PencilIcon className="size-3.5" />
                              Edit Score
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              onInspectMintInAudit(
                                post.tokenMint,
                                safeUrl ? post.metadataUri : undefined,
                              )
                            }
                            className="h-8 rounded-lg px-2.5 text-xs text-[#00C995] hover:text-[#00C995] hover:bg-[#00C995]/10 gap-1.5"
                          >
                            <SearchCheckIcon className="size-3.5" />
                            Inspect Audit
                          </Button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Explicit Transaction Confirmation Modal */}
      <Dialog
        open={confirmPublishOpen}
        onOpenChange={(open) => {
          if (publishPhase === "idle") setConfirmPublishOpen(open);
        }}
      >
        <DialogContent className="sm:max-w-md rounded-2xl border border-white/10 bg-[#11171D]">
          <DialogHeader>
            <DialogTitle className="text-[#F1F5F9]">
              Confirm On-Chain ProjectPost
            </DialogTitle>
            <DialogDescription className="text-[#94A3B8]">
              Review the parameters before signing with your Solana wallet. This
              initializes a new{" "}
              <code className="font-mono text-[#F1F5F9]">ProjectPost</code> PDA
              on <span className="font-mono text-[#F1F5F9]">{cluster}</span>.
            </DialogDescription>
          </DialogHeader>

          <div className="w-full max-w-full min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#0B0F12] p-4 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Token Mint</span>
              <span className="font-mono text-[#F1F5F9]">
                {formatMiddleAddress(trimmedMint, 6, 6)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#94A3B8]">Trust Score</span>
              <TrustScoreBadge score={clampedScore} />
            </div>
            <div className="space-y-1">
              <span className="text-[#94A3B8]">Metadata URI</span>
              <p className="font-mono text-[11px] text-[#F1F5F9] break-all">
                {trimmedUri}
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={publishPhase !== "idle"}
              onClick={() => setConfirmPublishOpen(false)}
              className="h-9 rounded-xl border-white/10 bg-[#0B0F12]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={publishPhase !== "idle"}
              onClick={handleConfirmPublish}
              className="h-9 rounded-xl bg-[#00C995] text-[#052018] hover:bg-[#00b585] font-semibold gap-2"
            >
              {publishPhase !== "idle" ? (
                <>
                  <Loader2Icon className="size-4 animate-spin" />
                  {publishPhase === "signing"
                    ? "Awaiting Signature…"
                    : "Confirming…"}
                </>
              ) : (
                "Sign & Publish"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
