use anchor_lang::prelude::*;

use crate::constants::{MAX_METADATA_URI_LEN, MAX_PROJECT_NAME_LEN, MAX_PROJECT_SYMBOL_LEN};

/// Lifecycle of a registered project.
///
/// `Active`      — accepting metadata updates and community reactions.
/// `Suspended`   — protocol-admin freeze; no metadata/reaction changes.
/// `Closed`      — authority requested closure; only `close_project` remains.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
#[repr(u8)]
pub enum ProjectStatus {
    Active,
    Suspended,
    Closed,
}

/// Community reaction kinds. Each wallet may hold exactly one reaction per
/// project and may change it, but may never accumulate multiple votes.
#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
#[repr(u8)]
pub enum ReactionKind {
    Safe,
    Rug,
    Neutral,
}

/// Canonical project identity. One project per mint, enforced by the
/// `["project", mint]` PDA. `authority` is the registrant; it is *not* an
/// endorsement and carries no security claim.
#[account]
#[derive(InitSpace)]
pub struct Project {
    pub authority: Pubkey,
    pub pending_authority: Option<Pubkey>,
    pub mint: Pubkey,
    #[max_len(MAX_PROJECT_NAME_LEN)]
    pub name: String,
    #[max_len(MAX_PROJECT_SYMBOL_LEN)]
    pub symbol: String,
    #[max_len(MAX_METADATA_URI_LEN)]
    pub metadata_uri: String,
    pub status: ProjectStatus,
    pub created_at: i64,
    pub updated_at: i64,
    /// Number of metadata/status mutations, for auditability.
    pub update_count: u32,
    /// Bumped whenever authority changes.
    pub version: u16,
    /// Community reputation counters. These are opinions, not attestations.
    pub safe_reactions: u64,
    pub rug_reactions: u64,
    pub neutral_reactions: u64,
    /// Number of attestations ever issued for this project.
    pub attestation_count: u32,
    /// Most recent attestation PDA. Consumers MUST still check revocation and
    /// expiry on the referenced account.
    pub current_attestation: Option<Pubkey>,
    pub bump: u8,
    pub _reserved: [u8; 32],
}

impl Project {
    pub const LEN: usize = 8 + Project::INIT_SPACE;

    pub fn is_reactive(&self) -> bool {
        self.status == ProjectStatus::Active
    }
}

/// Delegated project operator. Created by the project authority, scoped to a
/// single project, with an explicit permission bitmask.
#[account]
#[derive(InitSpace)]
pub struct ProjectDelegate {
    pub project: Pubkey,
    pub wallet: Pubkey,
    pub permissions: u8,
    pub granted_at: i64,
    pub bump: u8,
}

impl ProjectDelegate {
    pub const LEN: usize = 8 + ProjectDelegate::INIT_SPACE;
}

/// One wallet, one reaction per project. `weight` is reserved for a future
/// transparent weighting mechanism; it is always `1` today.
#[account]
#[derive(InitSpace)]
pub struct ProjectReaction {
    pub project: Pubkey,
    pub voter: Pubkey,
    pub kind: ReactionKind,
    pub weight: u16,
    pub created_at: i64,
    pub updated_at: i64,
    pub bump: u8,
}

impl ProjectReaction {
    pub const LEN: usize = 8 + ProjectReaction::INIT_SPACE;
}
