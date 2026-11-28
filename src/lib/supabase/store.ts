import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuditResult } from "@/lib/types";

interface TxReceiptRecord {
  id: string;
  scanId?: string;
  walletAddress: string;
  cluster: string;
  actionType: string;
  mintAddress?: string;
  destinationAddress?: string;
  amountLamports: string;
  txSignature: string;
  overrideUsed: boolean;
  createdAt: string;
}

const memoryScans: AuditResult[] = [];
const memoryReceipts: TxReceiptRecord[] = [];

function getServerSupabase(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) return null;
  return createClient(url, serviceKey, { auth: { persistSession: false } });
}

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

export async function saveAuditScan(result: AuditResult): Promise<void> {
  memoryScans.unshift(result);
  if (memoryScans.length > 50) memoryScans.pop();

  const sb = getServerSupabase();
  if (!sb) return;

  const { error: scanError } = await sb.from("scans").insert({
    id: result.scanId,
    mint_address: result.mintAddress,
    project_url: result.projectUrl,
    cluster: result.cluster,
    token_symbol: result.tokenSymbol,
    token_name: result.tokenName,
    trust_score: result.trustScore,
    verdict: result.verdict,
    evidence_hash: result.evidenceHashHex,
    attestation_tx: result.attestationTx,
    attestation_pda: result.attestationPda,
    spoken_summary: result.spokenSummary,
    agent_trace: result.agentTrace,
    onchain_snapshot: result.onchainSnapshot,
    offchain_snapshot: result.offchainSnapshot,
    degraded_sources: result.degradedSources,
  });

  if (scanError) {
    console.error("[supabase] failed to insert scan:", scanError.message);
    return;
  }

  if (result.findings.length > 0) {
    const rows = result.findings.map((f) => ({
      scan_id: result.scanId,
      source: f.source,
      severity: f.severity,
      code: f.code,
      title: f.title,
      detail: f.detail,
      score_delta: f.scoreDelta,
      evidence_url: f.evidenceUrl ?? null,
    }));
    const { error: findingsError } = await sb.from("risk_findings").insert(rows);
    if (findingsError) {
      console.error("[supabase] failed to insert findings:", findingsError.message);
    }
  }
}

export async function getRecentScans(limit = 15): Promise<AuditResult[]> {
  const sb = getServerSupabase();
  if (!sb) {
    return memoryScans.slice(0, limit);
  }

  const { data, error } = await sb
    .from("scans")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);

  if (error || !data) {
    return memoryScans.slice(0, limit);
  }

  return data.map((row) => ({
    scanId: row.id as string,
    mintAddress: (row.mint_address as string | null) ?? null,
    projectUrl: (row.project_url as string | null) ?? null,
    cluster: (row.cluster as "devnet" | "mainnet-beta") ?? "devnet",
    tokenSymbol: (row.token_symbol as string | null) ?? "UNKNOWN",
    tokenName: (row.token_name as string | null) ?? "Unknown Token",
    trustScore: row.trust_score as number,
    verdict: row.verdict as AuditResult["verdict"],
    hardBlocked: row.verdict === "BLOCK",
    flagsBitmask: 0,
    evidenceHashHex: (row.evidence_hash as string) ?? "",
    attestationPda: (row.attestation_pda as string | null) ?? null,
    attestationTx: (row.attestation_tx as string | null) ?? null,
    spokenSummary: (row.spoken_summary as string) ?? "",
    findings: [],
    agentTrace: (row.agent_trace as AuditResult["agentTrace"]) ?? [],
    onchainSnapshot: row.onchain_snapshot as AuditResult["onchainSnapshot"],
    offchainSnapshot: row.offchain_snapshot as AuditResult["offchainSnapshot"],
    degradedSources: (row.degraded_sources as string[]) ?? [],
    createdAt: row.created_at as string,
  }));
}

export async function saveTxReceipt(record: TxReceiptRecord): Promise<void> {
  memoryReceipts.unshift(record);
  if (memoryReceipts.length > 50) memoryReceipts.pop();

  const sb = getServerSupabase();
  if (!sb) return;

  const { error } = await sb.from("tx_receipts").insert({
    id: record.id,
    scan_id: record.scanId ?? null,
    wallet_address: record.walletAddress,
    cluster: record.cluster,
    action_type: record.actionType,
    mint_address: record.mintAddress ?? null,
    destination_address: record.destinationAddress ?? null,
    amount_lamports: record.amountLamports,
    tx_signature: record.txSignature,
    override_used: record.overrideUsed,
  });

  if (error) {
    console.error("[supabase] failed to insert tx_receipt:", error.message);
  }
}
