use anchor_lang::prelude::*;

/// Dimension of a security assessment. Stored on-chain as a compact enum; the
/// full narrative and evidence live off-chain behind `assessment_hash`.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
#[repr(u8)]
pub enum AssessmentCategory {
    Contract,
    Liquidity,
    HolderConcentration,
    Authority,
    Metadata,
    Transparency,
    SocialEngineering,
    SuspiciousActivity,
    Composite,
}

impl AssessmentCategory {
    pub fn bit(self) -> u16 {
        1u16 << (self as u8)
    }
}

/// Coarse risk classification. Intentionally NOT a 0-100 "trust score": the
/// numeric model output and its confidence stay off-chain, while this enum is
/// the signable on-chain commitment.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
#[repr(u8)]
pub enum RiskLevel {
    Low,
    Moderate,
    High,
    Critical,
    Unknown,
}

/// Authorized attester. Registration is administrator-curated; attestations
/// additionally require the attester wallet's own signature, so the admin
/// cannot forge an attestation on the attester's behalf.
#[account]
#[derive(InitSpace)]
pub struct Attester {
    pub wallet: Pubkey,
    /// Bitmask of `AssessmentCategory::bit()` values this attester may sign.
    pub categories: u16,
    pub active: bool,
    pub registered_at: i64,
    pub revoked_at: i64,
    /// Number of attestations this attester has issued; used as PDA nonce.
    pub attestation_count: u64,
    pub bump: u8,
}

impl Attester {
    pub const LEN: usize = 8 + Attester::INIT_SPACE;

    pub fn can_attest(&self, category: AssessmentCategory) -> bool {
        self.active && (self.categories & category.bit()) != 0
    }
}

/// Append-only, individually revocable security attestation.
///
/// The on-chain Ed25519 signature that authorizes this account is the Solana
/// transaction signature of the registered attester wallet — verified by the
/// runtime. No private key ever touches the chain.
#[account]
#[derive(InitSpace)]
pub struct Attestation {
    pub project: Pubkey,
    pub attester: Pubkey,
    /// SHA-256 (or equivalent 32-byte commitment) of the canonical off-chain
    /// assessment document.
    pub assessment_hash: [u8; 32],
    pub category: AssessmentCategory,
    pub risk_level: RiskLevel,
    /// Model confidence 0-100. Not a probability guarantee.
    pub confidence: u8,
    pub issued_at: i64,
    pub expires_at: i64,
    pub revoked: bool,
    pub revoked_at: i64,
    /// Per-attester sequence number; also the PDA nonce.
    pub seq: u64,
    /// Attestation schema version.
    pub version: u16,
    pub bump: u8,
    pub _reserved: [u8; 32],
}

impl Attestation {
    pub const LEN: usize = 8 + Attestation::INIT_SPACE;

    pub fn is_valid_at(&self, now: i64) -> bool {
        !self.revoked && self.expires_at > now
    }
}
