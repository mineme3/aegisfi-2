use anchor_lang::prelude::*;

use crate::errors::AegisError;
use crate::events::VaultInitialized;
use crate::state::GuardVault;
use crate::constants::GUARD_VAULT_SEED;

#[derive(Accounts)]
pub struct InitializeVault<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        init,
        payer = owner,
        space = 8 + GuardVault::INIT_SPACE,
        seeds = [GUARD_VAULT_SEED, owner.key().as_ref()],
        bump
    )]
    pub vault: Account<'info, GuardVault>,

    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_vault(
    ctx: Context<InitializeVault>,
    min_trust_score: u8,
    daily_limit_lamports: u64,
) -> Result<()> {
    require!(min_trust_score <= 100, AegisError::InvalidTrustScore);
    require!(daily_limit_lamports > 0, AegisError::InvalidDailyLimit);

    let now = Clock::get()?.unix_timestamp;
    let vault = &mut ctx.accounts.vault;
    vault.owner = ctx.accounts.owner.key();
    vault.min_trust_score = min_trust_score;
    vault.daily_limit_lamports = daily_limit_lamports;
    vault.spent_today_lamports = 0;
    vault.last_reset_ts = now;
    vault.is_paused = false;
    vault.override_count = 0;
    vault.bump = ctx.bumps.vault;
    vault._reserved = [0; 32];

    emit!(VaultInitialized {
        vault: vault.key(),
        owner: vault.owner,
        min_trust_score,
        daily_limit_lamports,
    });

    Ok(())
}
