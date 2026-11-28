use anchor_lang::prelude::*;

use crate::constants::GUARD_VAULT_SEED;
use crate::errors::AegisError;
use crate::events::PolicyUpdated;
use crate::state::GuardVault;

#[derive(Accounts)]
pub struct UpdatePolicy<'info> {
    pub owner: Signer<'info>,

    #[account(
        mut,
        has_one = owner,
        seeds = [GUARD_VAULT_SEED, owner.key().as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, GuardVault>,
}

pub fn handle_update_policy(
    ctx: Context<UpdatePolicy>,
    min_trust_score: u8,
    daily_limit_lamports: u64,
    is_paused: bool,
) -> Result<()> {
    require!(min_trust_score <= 100, AegisError::InvalidTrustScore);
    require!(daily_limit_lamports > 0, AegisError::InvalidDailyLimit);

    let vault = &mut ctx.accounts.vault;
    vault.min_trust_score = min_trust_score;
    vault.daily_limit_lamports = daily_limit_lamports;
    vault.is_paused = is_paused;

    emit!(PolicyUpdated {
        vault: vault.key(),
        owner: vault.owner,
        min_trust_score,
        daily_limit_lamports,
        is_paused,
    });

    Ok(())
}
