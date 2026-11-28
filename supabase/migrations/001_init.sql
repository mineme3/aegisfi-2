-- AegisFi Supabase Schema
-- Links off-chain Firecrawl + Solana audits to on-chain TokenAttestation PDAs via evidence_hash

create extension if not exists "pgcrypto";

create table if not exists public.scans (
  id uuid primary key default gen_random_uuid(),
  mint_address text,
  project_url text,
  cluster text not null default 'devnet' check (cluster in ('devnet', 'mainnet-beta')),
  token_symbol text,
  token_name text,
  trust_score integer not null check (trust_score >= 0 and trust_score <= 100),
  verdict text not null check (verdict in ('SAFE', 'CAUTION', 'BLOCK')),
  evidence_hash text not null,
  attestation_tx text,
  attestation_pda text,
  spoken_summary text not null,
  agent_trace jsonb not null default '[]'::jsonb,
  onchain_snapshot jsonb not null default '{}'::jsonb,
  offchain_snapshot jsonb not null default '{}'::jsonb,
  degraded_sources text[] not null default '{}',
  wallet_address text,
  created_at timestamptz not null default now()
);

create index if not exists idx_scans_created_at on public.scans (created_at desc);
create index if not exists idx_scans_mint_address on public.scans (mint_address);
create index if not exists idx_scans_verdict on public.scans (verdict);

create table if not exists public.risk_findings (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid not null references public.scans(id) on delete cascade,
  source text not null check (source in ('onchain', 'firecrawl', 'cross_check', 'simulation')),
  severity text not null check (severity in ('critical', 'warning', 'info', 'positive')),
  code text not null,
  title text not null,
  detail text not null,
  score_delta integer not null default 0,
  evidence_url text,
  created_at timestamptz not null default now()
);

create index if not exists idx_risk_findings_scan_id on public.risk_findings (scan_id);

create table if not exists public.tx_receipts (
  id uuid primary key default gen_random_uuid(),
  scan_id uuid references public.scans(id) on delete set null,
  wallet_address text not null,
  cluster text not null default 'devnet',
  action_type text not null check (action_type in ('vault_init', 'vault_deposit', 'vault_withdraw', 'guarded_payout', 'override_payout')),
  mint_address text,
  destination_address text,
  amount_lamports text not null,
  tx_signature text not null unique,
  override_used boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists idx_tx_receipts_wallet on public.tx_receipts (wallet_address, created_at desc);

alter table public.scans enable row level security;
alter table public.risk_findings enable row level security;
alter table public.tx_receipts enable row level security;

create policy "Public read scans"
  on public.scans for select
  using (true);

create policy "Public read risk_findings"
  on public.risk_findings for select
  using (true);

create policy "Public read tx_receipts"
  on public.tx_receipts for select
  using (true);

alter publication supabase_realtime add table public.scans;
