use anchor_lang::prelude::*;

use crate::constants::{
    ASSESSMENT_CATEGORY_MASK, ATTESTER_SEED, PROTOCOL_SEED,
};
use crate::errors::AegisError;
use crate::events::{AttesterRegistered, AttesterRevoked, AttesterRotated, AttesterUpdated};
use crate::state::{Attester, ProtocolConfig};

fn validate_categories(categories: u16) -> Result<()> {
    require!(
        categories != 0 && categories & !ASSESSMENT_CATEGORY_MASK == 0,
        AegisError::InvalidAttesterCategories
    );
    Ok(())
}

// ---------------------------------------------------------------------------
// register_attester
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(wallet: Pubkey, categories: u16)]
pub struct RegisterAttester<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = config.bump,
        has_one = admin @ AegisError::Unauthorized
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        init,
        payer = admin,
        space = Attester::LEN,
        seeds = [ATTESTER_SEED, wallet.as_ref()],
        bump
    )]
    pub attester: Account<'info, Attester>,

    pub system_program: Program<'info, System>,
}

pub fn handle_register_attester(
    ctx: Context<RegisterAttester>,
    wallet: Pubkey,
    categories: u16,
) -> Result<()> {
    validate_categories(categories)?;

    let now = Clock::get()?.unix_timestamp;
    let attester = &mut ctx.accounts.attester;
    attester.wallet = wallet;
    attester.categories = categories;
    attester.active = true;
    attester.registered_at = now;
    attester.revoked_at = 0;
    attester.attestation_count = 0;
    attester.bump = ctx.bumps.attester;

    emit!(AttesterRegistered {
        attester: wallet,
        categories,
        registered_by: ctx.accounts.admin.key(),
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// update_attester
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct UpdateAttester<'info> {
    pub admin: Signer<'info>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = config.bump,
        has_one = admin @ AegisError::Unauthorized
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [ATTESTER_SEED, attester.wallet.as_ref()],
        bump = attester.bump
    )]
    pub attester: Account<'info, Attester>,
}

pub fn handle_update_attester(
    ctx: Context<UpdateAttester>,
    categories: u16,
    active: bool,
) -> Result<()> {
    validate_categories(categories)?;

    let now = Clock::get()?.unix_timestamp;
    let attester = &mut ctx.accounts.attester;
    attester.categories = categories;
    attester.active = active;
    attester.revoked_at = if active { 0 } else { now };

    emit!(AttesterUpdated {
        attester: attester.wallet,
        categories,
        active,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// revoke_attester
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct RevokeAttester<'info> {
    pub admin: Signer<'info>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = config.bump,
        has_one = admin @ AegisError::Unauthorized
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [ATTESTER_SEED, attester.wallet.as_ref()],
        bump = attester.bump
    )]
    pub attester: Account<'info, Attester>,
}

pub fn handle_revoke_attester(ctx: Context<RevokeAttester>) -> Result<()> {
    require!(ctx.accounts.attester.active, AegisError::AttesterInactive);

    let now = Clock::get()?.unix_timestamp;
    let attester = &mut ctx.accounts.attester;
    attester.active = false;
    attester.revoked_at = now;

    emit!(AttesterRevoked {
        attester: attester.wallet,
        revoked_by: ctx.accounts.admin.key(),
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// rotate_attester
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(new_wallet: Pubkey)]
pub struct RotateAttester<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = config.bump,
        has_one = admin @ AegisError::Unauthorized
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [ATTESTER_SEED, previous_attester.wallet.as_ref()],
        bump = previous_attester.bump
    )]
    pub previous_attester: Account<'info, Attester>,

    #[account(
        init,
        payer = admin,
        space = Attester::LEN,
        seeds = [ATTESTER_SEED, new_wallet.as_ref()],
        bump
    )]
    pub new_attester: Account<'info, Attester>,

    pub system_program: Program<'info, System>,
}

pub fn handle_rotate_attester(ctx: Context<RotateAttester>, new_wallet: Pubkey) -> Result<()> {
    require!(
        ctx.accounts.previous_attester.active,
        AegisError::AttesterInactive
    );
    require_keys_neq!(
        new_wallet,
        ctx.accounts.previous_attester.wallet,
        AegisError::AttesterUnchanged
    );

    let now = Clock::get()?.unix_timestamp;
    let categories = ctx.accounts.previous_attester.categories;

    let previous = &mut ctx.accounts.previous_attester;
    previous.active = false;
    previous.revoked_at = now;

    let next = &mut ctx.accounts.new_attester;
    next.wallet = new_wallet;
    next.categories = categories;
    next.active = true;
    next.registered_at = now;
    next.revoked_at = 0;
    next.attestation_count = 0;
    next.bump = ctx.bumps.new_attester;

    emit!(AttesterRotated {
        previous_attester: previous.wallet,
        new_attester: new_wallet,
        categories,
        timestamp: now,
    });

    Ok(())
}
