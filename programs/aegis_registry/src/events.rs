use anchor_lang::prelude::*;

use crate::state::{AssessmentCategory, ProjectStatus, ReactionKind, RiskLevel};

// ---------------------------------------------------------------------------
// Protocol lifecycle
// ---------------------------------------------------------------------------

#[event]
pub struct ProtocolInitialized {
    pub admin: Pubkey,
    pub max_attestation_ttl: i64,
    pub protocol_version: u16,
    pub timestamp: i64,
}

#[event]
pub struct ProtocolConfigUpdated {
    pub admin: Pubkey,
    pub max_attestation_ttl: i64,
    pub protocol_version: u16,
    pub timestamp: i64,
}

#[event]
pub struct ProtocolPaused {
    pub admin: Pubkey,
    pub reason: u8,
    pub timestamp: i64,
}

#[event]
pub struct ProtocolResumed {
    pub admin: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ProtocolAdminTransferStarted {
    pub current_admin: Pubkey,
    pub pending_admin: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ProtocolAdminTransferred {
    pub previous_admin: Pubkey,
    pub new_admin: Pubkey,
    pub timestamp: i64,
}

// ---------------------------------------------------------------------------
// Projects
// ---------------------------------------------------------------------------

#[event]
pub struct ProjectRegistered {
    pub project: Pubkey,
    pub mint: Pubkey,
    pub authority: Pubkey,
    pub name: String,
    pub symbol: String,
    pub metadata_uri: String,
    pub timestamp: i64,
}

#[event]
pub struct ProjectUpdated {
    pub project: Pubkey,
    pub authority: Pubkey,
    pub metadata_uri: String,
    pub update_count: u32,
    pub timestamp: i64,
}

#[event]
pub struct ProjectStatusChanged {
    pub project: Pubkey,
    pub actor: Pubkey,
    pub previous_status: ProjectStatus,
    pub new_status: ProjectStatus,
    pub timestamp: i64,
}

#[event]
pub struct ProjectAuthorityTransferStarted {
    pub project: Pubkey,
    pub current_authority: Pubkey,
    pub pending_authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ProjectAuthorityTransferred {
    pub project: Pubkey,
    pub previous_authority: Pubkey,
    pub new_authority: Pubkey,
    pub version: u16,
    pub timestamp: i64,
}

#[event]
pub struct ProjectClosed {
    pub project: Pubkey,
    pub mint: Pubkey,
    pub authority: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct ProjectDelegateRegistered {
    pub project: Pubkey,
    pub wallet: Pubkey,
    pub permissions: u8,
    pub timestamp: i64,
}

#[event]
pub struct ProjectDelegateRevoked {
    pub project: Pubkey,
    pub wallet: Pubkey,
    pub timestamp: i64,
}

// ---------------------------------------------------------------------------
// Community reactions
// ---------------------------------------------------------------------------

#[event]
pub struct ReactionSubmitted {
    pub project: Pubkey,
    pub voter: Pubkey,
    pub kind: ReactionKind,
    pub weight: u16,
    pub safe_reactions: u64,
    pub rug_reactions: u64,
    pub neutral_reactions: u64,
    pub timestamp: i64,
}

#[event]
pub struct ReactionUpdated {
    pub project: Pubkey,
    pub voter: Pubkey,
    pub previous_kind: ReactionKind,
    pub new_kind: ReactionKind,
    pub safe_reactions: u64,
    pub rug_reactions: u64,
    pub neutral_reactions: u64,
    pub timestamp: i64,
}

// ---------------------------------------------------------------------------
// Attesters
// ---------------------------------------------------------------------------

#[event]
pub struct AttesterRegistered {
    pub attester: Pubkey,
    pub categories: u16,
    pub registered_by: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct AttesterUpdated {
    pub attester: Pubkey,
    pub categories: u16,
    pub active: bool,
    pub timestamp: i64,
}

#[event]
pub struct AttesterRevoked {
    pub attester: Pubkey,
    pub revoked_by: Pubkey,
    pub timestamp: i64,
}

#[event]
pub struct AttesterRotated {
    pub previous_attester: Pubkey,
    pub new_attester: Pubkey,
    pub categories: u16,
    pub timestamp: i64,
}

// ---------------------------------------------------------------------------
// Attestations
// ---------------------------------------------------------------------------

#[event]
pub struct AttestationCreated {
    pub attestation: Pubkey,
    pub project: Pubkey,
    pub attester: Pubkey,
    pub assessment_hash: [u8; 32],
    pub category: AssessmentCategory,
    pub risk_level: RiskLevel,
    pub confidence: u8,
    pub issued_at: i64,
    pub expires_at: i64,
    pub seq: u64,
    pub version: u16,
}

#[event]
pub struct AttestationRevoked {
    pub attestation: Pubkey,
    pub project: Pubkey,
    pub attester: Pubkey,
    pub revoked_by: Pubkey,
    pub timestamp: i64,
}
