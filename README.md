# AegisFi 2.0

**AI-assisted, decentralized security intelligence for Solana tokens.**

AegisFi separates three signals that are usually conflated:

| Signal | Source | Verifiable |
|---|---|---|
| **AI assessment** | Gemini + deterministic scorer, committed on-chain as a hash | Recompute the canonical hash |
| **Community reputation** | One wallet, one reaction, aggregated on-chain | Read the project and reaction PDAs |
| **Attester finding** | A registered attester signs a risk assessment | On-chain account + Ed25519 transaction signature |

> AegisFi does not guarantee that a token is safe. It makes security claims
> traceable, attributable, and independently checkable.

---

## Status

- **Phase 1 complete:** new `aegis_registry` Anchor program (projects,
  reactions, attesters, append-only attestations, admin/pause/two-step
  transfers).
- **Phase 2 complete:** Rust unit tests + a 12-step SVM integration suite,
  including negative authorization tests. All suites pass on a fresh Surfpool.
- **Phase 3 scripted, not deployed:** devnet deployment is intentionally gated on
  explicit authorization.
- The existing Next.js app and legacy `aegis_protocol` (GuardVault) are preserved
  and still tested. The legacy attestation model is **known unsafe** and must not
  be presented as proof of safety.

See [`docs/00-ASSESSMENT.md`](docs/00-ASSESSMENT.md) for the full assessment,
gap analysis, and roadmap.

---

## Quick start

```bash
# Rust program tests
cargo test -p aegis_registry

# TypeScript typecheck + unit tests
npm install
npm run typecheck
npm run test

# Fresh local SVM + all on-chain integration tests
./scripts/test-integration.sh

# Run the app
npm run dev
```

Prerequisites: Rust, Anchor 1.2.2, Node 24, and Surfpool 1.8+.

---

## Repository layout

```text
programs/aegis_registry/   NEW security intelligence protocol
programs/aegis_protocol/   existing GuardVault execution layer
src/lib/solana/registry/   TypeScript client for the new program
src/lib/solana/program/    TypeScript client for the legacy program
src/app/                   Next.js app and transitional API routes
tests/                     SVM integration suites
scripts/test-integration.sh
docs/                      architecture, security, API, database, AI, deployment
```

---

## Documentation

- [Assessment & plan](docs/00-ASSESSMENT.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Smart contract spec](docs/SMART_CONTRACT_SPEC.md)
- [Security model](docs/SECURITY_MODEL.md)
- [Threat model](docs/THREAT_MODEL.md)
- [API specification](docs/API_SPECIFICATION.md)
- [Database schema](docs/DATABASE_SCHEMA.md)
- [AI assessment spec](docs/AI_ASSESSMENT_SPEC.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Testing](docs/TESTING.md)
- [Roadmap](docs/ROADMAP.md)

---

## Safety notes

- Default cluster is **devnet**. Never deploy to mainnet without an audit,
  multisig authority, KMS-backed signer, and explicit approval.
- Never commit `.env` files, keypairs, or service-role keys.
- Treat all token metadata, websites, and RPC strings as untrusted input.
- Expired or revoked attestations must be rendered as invalid.
