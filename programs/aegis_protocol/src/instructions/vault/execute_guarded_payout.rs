use anchor_lang::prelude::*;

use crate::constants::{ATTESTATION_SEED, GUARD_VAULT_SEED, SECONDS_PER_DAY};
use crate::errors::AegisError;
use crate::events::GuardedPayoutExecuted;
use crate::instructions::transfer_lamports_from_pda;
use crate::state::{GuardVault, TokenAttestation, Verdict};

#[derive(Accounts)]
pub struct ExecuteGuardedPayout<'info> {
    pub owner: Signer<'info>,

    #[account(
        mut,
        has_one = owner,
        seeds = [GUARD_VAULT_SEED, owner.key().as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, GuardVault>,

    /// CHECK: Target token mint or protocol address being verified against attestation.
    pub target_mint: UncheckedAccount<'info>,

    #[account(
        seeds = [ATTESTATION_SEED, target_mint.key().as_ref()],
        bump = attestation.bump,
        constraint = attestation.mint == target_mint.key() @ AegisError::AttestationMismatch
    )]
    pub attestation: Account<'info, TokenAttestation>,

    /// CHECK: Recipient wallet or protocol account receiving SOL payout.
    #[account(mut)]
    pub destination: UncheckedAccount<'info>,
}

pub fn handle_execute_guarded_payout(
    ctx: Context<ExecuteGuardedPayout>,
    amount_lamports: u64,
    override_block: bool,
) -> Result<()> {
    require!(amount_lamports > 0, AegisError::InvalidAmount);

    let now = Clock::get()?.unix_timestamp;
    let vault = &mut ctx.accounts.vault;
    let attestation = &ctx.accounts.attestation;

    require!(!vault.is_paused, AegisError::VaultPaused);

    // Roll daily spend window forward cleanly after 24 hours.
    let elapsed = now.checked_sub(vault.last_reset_ts).unwrap_or(0);
    if elapsed >= SECONDS_PER_DAY {
        vault.spent_today_lamports = 0;
        vault.last_reset_ts = now;
    }

    let next_spent = vault
        .spent_today_lamports
        .checked_add(amount_lamports)
        .ok_or(AegisError::MathOverflow)?;
    require!(
        next_spent <= vault.daily_limit_lamports,
        AegisError::DailyLimitExceeded
    );

    let blocked_by_policy =
        attestation.verdict == Verdict::Block || attestation.trust_score < vault.min_trust_score;
    let mut override_used = false;
    if blocked_by_policy {
        require!(override_block, AegisError::FirewallBlocked);
        vault.override_count = vault
            .override_count
            .checked_add(1)
            .ok_or(AegisError::MathOverflow)?;
        override_used = true;
    }

    vault.spent_today_lamports = next_spent;

    transfer_lamports_from_pda(
        &ctx.accounts.vault.to_account_info(),
        &ctx.accounts.destination.to_account_info(),
        amount_lamports,
    )?;

    emit!(GuardedPayoutExecuted {
        vault: ctx.accounts.vault.key(),
        owner: ctx.accounts.owner.key(),
        destination: ctx.accounts.destination.key(),
        target_mint: ctx.accounts.target_mint.key(),
        amount_lamports,
        trust_score: attestation.trust_score,
        override_used,
        timestamp: now,
    });

    Ok(())
}
