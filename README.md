![AegisFi 2.0 Banner](./public/banner.png)

# AegisFi 2.0

**Voice-first Solana security intelligence and on-chain GuardVault firewall.**

AegisFi helps Solana traders avoid blind-signing into rug pulls by combining live Solana RPC inspection, Firecrawl website verification, Gemini contradiction analysis, ElevenLabs spoken risk briefings, and Rust/Anchor GuardVault enforcement on Solana Devnet.

- **Live App (Solana Devnet):** https://aegisfi.vercel.app
- **Demo Video:** [aegisfi-demo.mp4](./aegisfi-demo.mp4) · [GitHub Release (v2.0.0)](https://github.com/mineme3/aegisfi-2/releases/tag/v2.0.0)
- **Devnet `aegis_protocol` (GuardVault & Social Feed):** `sEzQc3D23LyeQNkE9XKN2HTdCUWitgG8RpzPpqrTkv6`
- **Devnet `aegis_registry` (2.0 Security Registry):** `9rYEu9SRR4wHLVL3Gt3nakypUFXyvmTQknjEr2LWe8xi`

---

## Why AegisFi?

Checking mint authority alone misses fake CertiK audit badges, broken documentation, dead GitHub repos, and Token-2022 traps such as `PermanentDelegate` extensions. Worse, many security tools collapse unrelated signals into a single opaque score that cannot be independently verified.

AegisFi separates three signals that should never be conflated:

| Signal | Source | Verifiable |
|---|---|---|
| **AI assessment** | Gemini + Firecrawl + deterministic scorer, committed on-chain as a SHA-256 hash | Recompute the canonical hash |
| **Community reputation** | One wallet, one reaction, aggregated on-chain | Read the project and reaction PDAs |
| **Attester finding** | Registered attester signs a risk assessment with category bitmask & TTL | On-chain account + Ed25519 signature |

> AegisFi does not guarantee that a token is safe. It makes security claims traceable, attributable, and independently checkable before you sign.

---

## How It Works

1. **On-Chain RPC Inspection (`src/lib/solana/inspector.ts`):** Inspects SPL and Token-2022 mints for active Mint/Freeze authorities, risky extensions (`PermanentDelegate`, etc.), and holder concentration.
2. **Off-Chain Firecrawl & Gemini Cross-Check (`src/lib/agent/aegis-agent.ts`):** Scrapes the project's website, sanitizes untrusted text (`wrapUntrustedBlock`), validates audit/GitHub links, and cross-checks marketing claims against verified chain state.
3. **Deterministic Scorer & Spoken Briefing (`src/lib/agent/scorer.ts`, `/api/voice/briefing`):** Issues a `SAFE`, `CAUTION`, or `BLOCK` verdict with a canonical SHA-256 evidence hash and triggers an ElevenLabs voice risk briefing.
4. **On-Chain GuardVault Firewall (`programs/aegis_protocol` & `programs/aegis_registry`):** Enforces per-vault `min_trust_score` and rolling 24-hour `daily_limit_lamports` policies in `execute_guarded_payout`, rejecting blocked tokens with `FirewallBlocked` unless explicitly overridden.

---

## Tech Stack

- **Blockchain & Smart Contracts:** Solana Devnet, Rust, Anchor (`1.2.2`), `@solana/kit` (`^8.6.0`), `@solana/react` (`^8.6.0`)
- **AI & Voice:** Google Gemini (`@ai-sdk/google` + Vercel AI SDK `ai`), Firecrawl (`@mendable/firecrawl-js`), ElevenLabs (`@elevenlabs/elevenlabs-js`)
- **Frontend & Persistence:** Next.js `16`, React `19`, TypeScript, Tailwind CSS, Supabase (`@supabase/supabase-js`)

---

## Repository Layout

```text
programs/aegis_registry/   AegisFi 2.0 security intelligence registry program
programs/aegis_protocol/   GuardVault execution layer & social security feed program
src/lib/agent/             Autonomous AegisAgent, Gemini client, sanitizer & scorer
src/lib/firecrawl/         Off-chain website & audit verification
src/lib/solana/registry/   TypeScript client for aegis_registry
src/lib/solana/program/    TypeScript client for aegis_protocol (GuardVault & social)
src/app/                   Next.js 16 App Router UI & API routes
src/components/            Rug-Shield, Guarded Swap, Voice Copilot & Social Feed UI
supabase/migrations/       PostgreSQL schema & Realtime feed setup
tests/                     SVM integration suites (Surfpool)
scripts/                   Local integration test runner
aegisfi-demo.mp4           Full walkthrough demo video (2:34)
```

---

## Quick Start

Prerequisites: Rust, Anchor `1.2.2`, Node.js `24+`, and Surfpool `1.8+` (for local SVM integration tests).

```bash
# Install dependencies
npm install

# Copy environment template and add your keys
cp .env.example .env.local

# TypeScript typecheck, lint, and unit tests
npm run typecheck
npm run lint
npm run test

# Rust smart-contract unit tests
cargo test -p aegis_registry

# Fresh local Surfpool + on-chain integration tests
./scripts/test-integration.sh

# Run the Next.js app locally
npm run dev
```

---

## Safety Notes

- Default cluster is **Solana Devnet**. Never deploy to mainnet without a third-party audit, multisig upgrade authority, KMS-backed attester keys, and explicit authorization.
- Never commit `.env*` files, keypairs, or service-role keys.
- Treat all scraped token websites, metadata, and RPC strings as untrusted input.
