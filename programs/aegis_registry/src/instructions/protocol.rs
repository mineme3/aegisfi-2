use anchor_lang::prelude::*;

use crate::constants::{
    DEFAULT_ATTESTATION_TTL, MAX_ATTESTATION_TTL, MIN_ATTESTATION_TTL, PROTOCOL_SEED,
};
use crate::errors::AegisError;
use crate::events::{
    ProtocolAdminTransferStarted, ProtocolAdminTransferred, ProtocolConfigUpdated,
    ProtocolInitialized, ProtocolPaused, ProtocolResumed,
};
use crate::state::ProtocolConfig;

// ---------------------------------------------------------------------------
// initialize_protocol
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct InitializeProtocol<'info> {
    #[account(mut)]
    pub admin: Signer<'info>,

    #[account(
        init,
        payer = admin,
        space = ProtocolConfig::LEN,
        seeds = [PROTOCOL_SEED],
        bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    pub system_program: Program<'info, System>,
}

pub fn handle_initialize_protocol(
    ctx: Context<InitializeProtocol>,
    max_attestation_ttl: Option<i64>,
) -> Result<()> {
    let ttl = max_attestation_ttl.unwrap_or(DEFAULT_ATTESTATION_TTL);
    require!(
        (MIN_ATTESTATION_TTL..=MAX_ATTESTATION_TTL).contains(&ttl),
        AegisError::InvalidAttestationTtl
    );

    let now = Clock::get()?.unix_timestamp;
    let config = &mut ctx.accounts.config;
    config.admin = ctx.accounts.admin.key();
    config.pending_admin = None;
    config.paused = false;
    config.pause_reason = 0;
    config.max_attestation_ttl = ttl;
    config.protocol_version = 1;
    config.total_projects = 0;
    config.total_attestations = 0;
    config.bump = ctx.bumps.config;
    config._reserved = [0; 64];

    emit!(ProtocolInitialized {
        admin: config.admin,
        max_attestation_ttl: ttl,
        protocol_version: config.protocol_version,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// update_protocol_config
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct UpdateProtocolConfig<'info> {
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump = config.bump,
        has_one = admin @ AegisError::Unauthorized
    )]
    pub config: Account<'info, ProtocolConfig>,
}

pub fn handle_update_protocol_config(
    ctx: Context<UpdateProtocolConfig>,
    max_attestation_ttl: i64,
) -> Result<()> {
    require!(
        (MIN_ATTESTATION_TTL..=MAX_ATTESTATION_TTL).contains(&max_attestation_ttl),
        AegisError::InvalidAttestationTtl
    );

    let now = Clock::get()?.unix_timestamp;
    let config = &mut ctx.accounts.config;
    config.max_attestation_ttl = max_attestation_ttl;
    config.protocol_version = config
        .protocol_version
        .checked_add(1)
        .ok_or(AegisError::MathOverflow)?;

    emit!(ProtocolConfigUpdated {
        admin: config.admin,
        max_attestation_ttl,
        protocol_version: config.protocol_version,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// pause_protocol / resume_protocol
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct PauseProtocol<'info> {
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump = config.bump,
        has_one = admin @ AegisError::Unauthorized
    )]
    pub config: Account<'info, ProtocolConfig>,
}

pub fn handle_pause_protocol(ctx: Context<PauseProtocol>, reason: u8) -> Result<()> {
    require!((1..=3).contains(&reason), AegisError::InvalidPauseReason);

    let now = Clock::get()?.unix_timestamp;
    let config = &mut ctx.accounts.config;
    config.paused = true;
    config.pause_reason = reason;

    emit!(ProtocolPaused {
        admin: config.admin,
        reason,
        timestamp: now,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct ResumeProtocol<'info> {
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump = config.bump,
        has_one = admin @ AegisError::Unauthorized
    )]
    pub config: Account<'info, ProtocolConfig>,
}

pub fn handle_resume_protocol(ctx: Context<ResumeProtocol>) -> Result<()> {
    let now = Clock::get()?.unix_timestamp;
    let config = &mut ctx.accounts.config;
    config.paused = false;
    config.pause_reason = 0;

    emit!(ProtocolResumed {
        admin: config.admin,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// Two-step administrator transfer
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct TransferProtocolAdmin<'info> {
    pub admin: Signer<'info>,

    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump = config.bump,
        has_one = admin @ AegisError::Unauthorized
    )]
    pub config: Account<'info, ProtocolConfig>,
}

pub fn handle_transfer_protocol_admin(
    ctx: Context<TransferProtocolAdmin>,
    new_admin: Pubkey,
) -> Result<()> {
    require_keys_neq!(new_admin, ctx.accounts.admin.key(), AegisError::AdminUnchanged);

    let now = Clock::get()?.unix_timestamp;
    let config = &mut ctx.accounts.config;
    config.pending_admin = Some(new_admin);

    emit!(ProtocolAdminTransferStarted {
        current_admin: config.admin,
        pending_admin: new_admin,
        timestamp: now,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct AcceptProtocolAdmin<'info> {
    pub new_admin: Signer<'info>,

    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,
}

pub fn handle_accept_protocol_admin(ctx: Context<AcceptProtocolAdmin>) -> Result<()> {
    let pending = ctx
        .accounts
        .config
        .pending_admin
        .ok_or(AegisError::NoPendingAdmin)?;
    require_keys_eq!(
        pending,
        ctx.accounts.new_admin.key(),
        AegisError::InvalidPendingAdmin
    );

    let now = Clock::get()?.unix_timestamp;
    let config = &mut ctx.accounts.config;
    let previous_admin = config.admin;
    config.admin = pending;
    config.pending_admin = None;
    config.protocol_version = config
        .protocol_version
        .checked_add(1)
        .ok_or(AegisError::MathOverflow)?;

    emit!(ProtocolAdminTransferred {
        previous_admin,
        new_admin: config.admin,
        timestamp: now,
    });

    Ok(())
}
