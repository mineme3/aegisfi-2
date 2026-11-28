use anchor_lang::prelude::*;
use anchor_lang::system_program::{transfer, Transfer};

use crate::constants::GUARD_VAULT_SEED;
use crate::errors::AegisError;
use crate::events::VaultDeposited;
use crate::state::GuardVault;

#[derive(Accounts)]
pub struct DepositVault<'info> {
    #[account(mut)]
    pub owner: Signer<'info>,

    #[account(
        mut,
        has_one = owner,
        seeds = [GUARD_VAULT_SEED, owner.key().as_ref()],
        bump = vault.bump
    )]
    pub vault: Account<'info, GuardVault>,

    pub system_program: Program<'info, System>,
}

pub fn handle_deposit_vault(ctx: Context<DepositVault>, amount_lamports: u64) -> Result<()> {
    require!(amount_lamports > 0, AegisError::InvalidAmount);

    let cpi_accounts = Transfer {
        from: ctx.accounts.owner.to_account_info(),
        to: ctx.accounts.vault.to_account_info(),
    };
    let cpi_ctx = CpiContext::new(ctx.accounts.system_program.key(), cpi_accounts);
    transfer(cpi_ctx, amount_lamports)?;

    emit!(VaultDeposited {
        vault: ctx.accounts.vault.key(),
        owner: ctx.accounts.owner.key(),
        amount_lamports,
    });

    Ok(())
}
