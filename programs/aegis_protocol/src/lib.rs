#![allow(unexpected_cfgs)]

use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use instructions::*;
use state::Verdict;

declare_id!("sEzQc3D23LyeQNkE9XKN2HTdCUWitgG8RpzPpqrTkv6");

#[program]
pub mod aegis_protocol {
    use super::*;

    // --- AegisFi Social (X-Style Project Feed & Community Reactions) ---

    pub fn create_project_post(
        ctx: Context<CreateProjectPost>,
        post_id: u64,
        token_mint: Pubkey,
        metadata_uri: String,
        trust_score: u8,
    ) -> Result<()> {
        handle_create_project_post(ctx, post_id, token_mint, metadata_uri, trust_score)
    }

    pub fn react_to_post(ctx: Context<ReactToPost>, reaction_type: u8) -> Result<()> {
        handle_react_to_post(ctx, reaction_type)
    }

    pub fn update_trust_score(ctx: Context<UpdateTrustScore>, new_score: u8) -> Result<()> {
        handle_update_trust_score(ctx, new_score)
    }

    // --- Supporting Security Module (GuardVault & TokenAttestation) ---

    pub fn initialize_vault(
        ctx: Context<InitializeVault>,
        min_trust_score: u8,
        daily_limit_lamports: u64,
    ) -> Result<()> {
        handle_initialize_vault(ctx, min_trust_score, daily_limit_lamports)
    }

    pub fn deposit_vault(ctx: Context<DepositVault>, amount_lamports: u64) -> Result<()> {
        handle_deposit_vault(ctx, amount_lamports)
    }

    pub fn withdraw_vault(ctx: Context<WithdrawVault>, amount_lamports: u64) -> Result<()> {
        handle_withdraw_vault(ctx, amount_lamports)
    }

    pub fn update_policy(
        ctx: Context<UpdatePolicy>,
        min_trust_score: u8,
        daily_limit_lamports: u64,
        is_paused: bool,
    ) -> Result<()> {
        handle_update_policy(ctx, min_trust_score, daily_limit_lamports, is_paused)
    }

    pub fn execute_guarded_payout(
        ctx: Context<ExecuteGuardedPayout>,
        amount_lamports: u64,
        override_block: bool,
    ) -> Result<()> {
        handle_execute_guarded_payout(ctx, amount_lamports, override_block)
    }

    pub fn create_attestation(
        ctx: Context<CreateAttestation>,
        trust_score: u8,
        verdict: Verdict,
        flags_bitmask: u32,
        evidence_hash: [u8; 32],
    ) -> Result<()> {
        handle_create_attestation(ctx, trust_score, verdict, flags_bitmask, evidence_hash)
    }

    pub fn update_attestation(
        ctx: Context<UpdateAttestation>,
        trust_score: u8,
        verdict: Verdict,
        flags_bitmask: u32,
        evidence_hash: [u8; 32],
    ) -> Result<()> {
        handle_update_attestation(ctx, trust_score, verdict, flags_bitmask, evidence_hash)
    }
}
