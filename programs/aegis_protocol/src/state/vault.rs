use anchor_lang::prelude::*;

#[derive(AnchorSerialize, AnchorDeserialize, Clone, Copy, PartialEq, Eq, InitSpace)]
pub enum Verdict {
    Safe,
    Caution,
    Block,
}

#[account]
#[derive(InitSpace)]
pub struct GuardVault {
    pub owner: Pubkey,
    pub daily_limit_lamports: u64,
    pub spent_today_lamports: u64,
    pub last_reset_ts: i64,
    pub override_count: u32,
    pub min_trust_score: u8,
    pub is_paused: bool,
    pub bump: u8,
    pub _reserved: [u8; 32],
}

#[account]
#[derive(InitSpace)]
pub struct TokenAttestation {
    pub mint: Pubkey,
    pub attester: Pubkey,
    pub evidence_hash: [u8; 32],
    pub updated_at: i64,
    pub flags_bitmask: u32,
    pub trust_score: u8,
    pub verdict: Verdict,
    pub bump: u8,
    pub _reserved: [u8; 32],
}
