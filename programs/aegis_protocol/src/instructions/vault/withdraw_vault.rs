use anchor_lang::prelude::*;

use crate::constants::GUARD_VAULT_SEED;
use crate::events::VaultWithdrawn;
use crate::instructions::transfer_lamports_from_pda;
use crate::state::GuardVault;

#[derive(Accounts)]
pub struct WithdrawVault<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        has_one = owner,
        seeds = [GUARD_VAULT_SEED, owner.key().as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, GuardVault>,
}

pub fn handle_withdraw_vault(ctx: Context<WithdrawVault>, amount_lamports: u64) -> Result<()> {
    transfer_lamports_from_pda(
        &ctx.accounts.vault.to_account_info(),
        &ctx.accounts.owner.to_account_info(),
        amount_lamports,
    )?;

    emit!(VaultWithdrawn {
        vault: ctx.accounts.vault.key(),
        owner: ctx.accounts.owner.key(),
        amount_lamports,
    });

    Ok(())
}
