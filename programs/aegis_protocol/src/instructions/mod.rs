pub mod attestation;
pub mod social;
pub mod vault;

pub use attestation::*;
pub use social::*;
pub use vault::*;

use anchor_lang::prelude::*;
use crate::errors::AegisError;

/// Transfers lamports from a program-owned vault PDA while preserving rent exemption.
pub fn transfer_lamports_from_pda(
    vault_info: &AccountInfo,
    destination_info: &AccountInfo,
    amount_lamports: u64,
) -> Result<()> {
    require!(amount_lamports > 0, AegisError::InvalidAmount);
    require_keys_neq!(vault_info.key(), destination_info.key(), AegisError::InvalidDestination);

    let rent = Rent::get()?;
    let min_rent = rent.minimum_balance(vault_info.data_len());
    let vault_lamports = vault_info.lamports();
    let remaining = vault_lamports
        .checked_sub(amount_lamports)
        .ok_or(AegisError::InsufficientVaultBalance)?;
    require!(remaining >= min_rent, AegisError::InsufficientVaultBalance);

    let mut from_lamports = vault_info.try_borrow_mut_lamports()?;
    let mut to_lamports = destination_info.try_borrow_mut_lamports()?;

    **from_lamports = remaining;
    **to_lamports = to_lamports
        .checked_add(amount_lamports)
        .ok_or(AegisError::MathOverflow)?;

    Ok(())
}
