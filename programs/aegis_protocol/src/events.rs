use anchor_lang::prelude::*;

use crate::state::Verdict;

#[event]
pub struct VaultInitialized {
    pub vault: Pubkey,
    pub owner: Pubkey,
    pub min_trust_score: u8,
    pub daily_limit_lamports: u64,
}

#[event]
pub struct PolicyUpdated {
    pub vault: Pubkey,
    pub owner: Pubkey,
    pub min_trust_score: u8,
    pub daily_limit_lamports: u64,
    pub is_paused: bool,
}

#[event]
pub struct VaultDeposited {
    pub vault: Pubkey,
    pub owner: Pubkey,
    pub amount_lamports: u64,
}

#[event]
pub struct VaultWithdrawn {
    pub vault: Pubkey,
    pub owner: Pubkey,
    pub amount_lamports: u64,
}

#[event]
pub struct AttestationPublished {
    pub attestation: Pubkey,
    pub mint: Pubkey,
    pub attester: Pubkey,
    pub trust_score: u8,
    pub verdict: Verdict,
    pub flags_bitmask: u32,
    pub evidence_hash: [u8; 32],
    pub updated_at: i64,
}

#[event]
pub struct GuardedPayoutExecuted {
    pub vault: Pubkey,
    pub owner: Pubkey,
    pub destination: Pubkey,
    pub target_mint: Pubkey,
    pub amount_lamports: u64,
    pub trust_score: u8,
    pub override_used: bool,
    pub timestamp: i64,
}

// AegisFi Social Events

#[event]
pub struct PostCreated {
    pub post: Pubkey,
    pub author: Pubkey,
    pub token_mint: Pubkey,
    pub post_id: u64,
    pub metadata_uri: String,
    pub trust_score: u8,
    pub created_at: i64,
}

#[event]
pub struct PostReacted {
    pub post: Pubkey,
    pub reactor: Pubkey,
    pub reaction_type: u8,
    pub bullish_votes: u64,
    pub rug_flags: u64,
}

#[event]
pub struct TrustScoreUpdated {
    pub post: Pubkey,
    pub author: Pubkey,
    pub old_score: u8,
    pub new_score: u8,
}
