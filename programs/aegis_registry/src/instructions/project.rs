use anchor_lang::prelude::*;
use anchor_spl::token_interface::Mint;

use crate::constants::{
    MAX_METADATA_URI_LEN, MAX_PROJECT_NAME_LEN, MAX_PROJECT_SYMBOL_LEN, PERMISSION_UPDATE_METADATA,
    PROJECT_DELEGATE_SEED, PROJECT_SEED, PROTOCOL_SEED, VALID_DELEGATE_PERMISSIONS,
};
use crate::errors::AegisError;
use crate::events::{
    ProjectAuthorityTransferStarted, ProjectAuthorityTransferred, ProjectClosed,
    ProjectDelegateRegistered, ProjectDelegateRevoked, ProjectRegistered, ProjectStatusChanged,
    ProjectUpdated,
};
use crate::instructions::{
    checked_inc_u16, checked_inc_u32, checked_inc_u64, is_valid_metadata_uri, is_valid_text,
    require_not_paused,
};
use crate::state::{Project, ProjectDelegate, ProjectStatus, ProtocolConfig};

// ---------------------------------------------------------------------------
// register_project
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(name: String, symbol: String, metadata_uri: String)]
pub struct RegisterProject<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [PROTOCOL_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    /// Validated as an SPL Token or Token-2022 mint by `InterfaceAccount`
    /// (owner check + mint unpacking, including Token-2022 account type).
    pub mint: InterfaceAccount<'info, Mint>,

    #[account(
        init,
        payer = authority,
        space = Project::LEN,
        seeds = [PROJECT_SEED, mint.key().as_ref()],
        bump
    )]
    pub project: Account<'info, Project>,

    pub system_program: Program<'info, System>,
}

pub fn handle_register_project(
    ctx: Context<RegisterProject>,
    name: String,
    symbol: String,
    metadata_uri: String,
) -> Result<()> {
    require_not_paused(&ctx.accounts.config)?;
    require!(
        is_valid_text(&name, MAX_PROJECT_NAME_LEN),
        AegisError::InvalidProjectName
    );
    require!(
        is_valid_text(&symbol, MAX_PROJECT_SYMBOL_LEN),
        AegisError::InvalidProjectSymbol
    );
    require!(
        metadata_uri.len() <= MAX_METADATA_URI_LEN,
        AegisError::MetadataUriTooLong
    );
    require!(
        is_valid_metadata_uri(&metadata_uri),
        AegisError::InvalidMetadataUri
    );

    let now = Clock::get()?.unix_timestamp;
    let authority = ctx.accounts.authority.key();
    let mint = ctx.accounts.mint.key();
    let project = &mut ctx.accounts.project;

    project.authority = authority;
    project.pending_authority = None;
    project.mint = mint;
    project.name = name.clone();
    project.symbol = symbol.clone();
    project.metadata_uri = metadata_uri.clone();
    project.status = ProjectStatus::Active;
    project.created_at = now;
    project.updated_at = now;
    project.update_count = 0;
    project.version = 1;
    project.safe_reactions = 0;
    project.rug_reactions = 0;
    project.neutral_reactions = 0;
    project.attestation_count = 0;
    project.current_attestation = None;
    project.bump = ctx.bumps.project;
    project._reserved = [0; 32];

    checked_inc_u64(&mut ctx.accounts.config.total_projects)?;

    emit!(ProjectRegistered {
        project: project.key(),
        mint,
        authority,
        name,
        symbol,
        metadata_uri,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// update_project_metadata (authority)
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct UpdateProjectMetadata<'info> {
    pub authority: Signer<'info>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump,
        has_one = authority @ AegisError::Unauthorized
    )]
    pub project: Account<'info, Project>,
}

pub fn handle_update_project_metadata(
    ctx: Context<UpdateProjectMetadata>,
    metadata_uri: String,
) -> Result<()> {
    require_not_paused(&ctx.accounts.config)?;
    require!(
        metadata_uri.len() <= MAX_METADATA_URI_LEN,
        AegisError::MetadataUriTooLong
    );
    require!(
        is_valid_metadata_uri(&metadata_uri),
        AegisError::InvalidMetadataUri
    );

    let now = Clock::get()?.unix_timestamp;
    let project = &mut ctx.accounts.project;
    require!(
        project.status != ProjectStatus::Closed,
        AegisError::ProjectClosed
    );

    project.metadata_uri = metadata_uri.clone();
    project.updated_at = now;
    checked_inc_u32(&mut project.update_count)?;

    emit!(ProjectUpdated {
        project: project.key(),
        authority: project.authority,
        metadata_uri,
        update_count: project.update_count,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// delegate_update_project_metadata
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct DelegateUpdateProjectMetadata<'info> {
    pub wallet: Signer<'info>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump
    )]
    pub project: Account<'info, Project>,

    #[account(
        seeds = [
            PROJECT_DELEGATE_SEED,
            project.key().as_ref(),
            wallet.key().as_ref()
        ],
        bump = delegate.bump,
        has_one = project @ AegisError::Unauthorized,
        constraint = delegate.wallet == wallet.key() @ AegisError::Unauthorized
    )]
    pub delegate: Account<'info, ProjectDelegate>,
}

pub fn handle_delegate_update_project_metadata(
    ctx: Context<DelegateUpdateProjectMetadata>,
    metadata_uri: String,
) -> Result<()> {
    require_not_paused(&ctx.accounts.config)?;
    require!(
        ctx.accounts.delegate.permissions & PERMISSION_UPDATE_METADATA != 0,
        AegisError::MissingDelegatePermission
    );
    require!(
        metadata_uri.len() <= MAX_METADATA_URI_LEN,
        AegisError::MetadataUriTooLong
    );
    require!(
        is_valid_metadata_uri(&metadata_uri),
        AegisError::InvalidMetadataUri
    );

    let now = Clock::get()?.unix_timestamp;
    let project = &mut ctx.accounts.project;
    require!(
        project.status != ProjectStatus::Closed,
        AegisError::ProjectClosed
    );

    project.metadata_uri = metadata_uri.clone();
    project.updated_at = now;
    checked_inc_u32(&mut project.update_count)?;

    emit!(ProjectUpdated {
        project: project.key(),
        authority: project.authority,
        metadata_uri,
        update_count: project.update_count,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// update_project_status
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct UpdateProjectStatus<'info> {
    pub actor: Signer<'info>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        mut,
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump
    )]
    pub project: Account<'info, Project>,
}

pub fn handle_update_project_status(
    ctx: Context<UpdateProjectStatus>,
    new_status: ProjectStatus,
) -> Result<()> {
    let actor = ctx.accounts.actor.key();
    let config = &ctx.accounts.config;
    let project = &mut ctx.accounts.project;

    let is_admin = actor == config.admin;
    let is_authority = actor == project.authority;
    require!(is_admin || is_authority, AegisError::Unauthorized);

    let previous = project.status;
    require!(new_status != previous, AegisError::InvalidStatusTransition);

    match new_status {
        // Only the authority can request closure, and only from a live state.
        ProjectStatus::Closed => {
            require!(is_authority, AegisError::InvalidStatusTransition);
        }
        // Only the protocol admin can suspend/resume.
        ProjectStatus::Active => {
            require!(
                is_admin && previous == ProjectStatus::Suspended,
                AegisError::InvalidStatusTransition
            );
        }
        ProjectStatus::Suspended => {
            require!(
                is_admin && previous == ProjectStatus::Active,
                AegisError::InvalidStatusTransition
            );
        }
    }

    let now = Clock::get()?.unix_timestamp;
    project.status = new_status;
    project.updated_at = now;
    checked_inc_u32(&mut project.update_count)?;

    emit!(ProjectStatusChanged {
        project: project.key(),
        actor,
        previous_status: previous,
        new_status,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// Two-step project authority transfer
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct TransferProjectAuthority<'info> {
    pub authority: Signer<'info>,

    #[account(
        mut,
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump,
        has_one = authority @ AegisError::Unauthorized
    )]
    pub project: Account<'info, Project>,
}

pub fn handle_transfer_project_authority(
    ctx: Context<TransferProjectAuthority>,
    new_authority: Pubkey,
) -> Result<()> {
    require_keys_neq!(
        new_authority,
        ctx.accounts.project.authority,
        AegisError::AuthorityUnchanged
    );
    require!(
        ctx.accounts.project.status != ProjectStatus::Closed,
        AegisError::ProjectClosed
    );

    let now = Clock::get()?.unix_timestamp;
    let project = &mut ctx.accounts.project;
    project.pending_authority = Some(new_authority);

    emit!(ProjectAuthorityTransferStarted {
        project: project.key(),
        current_authority: project.authority,
        pending_authority: new_authority,
        timestamp: now,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct AcceptProjectAuthority<'info> {
    pub new_authority: Signer<'info>,

    #[account(
        mut,
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump
    )]
    pub project: Account<'info, Project>,
}

pub fn handle_accept_project_authority(ctx: Context<AcceptProjectAuthority>) -> Result<()> {
    let pending = ctx
        .accounts
        .project
        .pending_authority
        .ok_or(AegisError::NoPendingAuthority)?;
    require_keys_eq!(
        pending,
        ctx.accounts.new_authority.key(),
        AegisError::InvalidPendingAuthority
    );

    let now = Clock::get()?.unix_timestamp;
    let project = &mut ctx.accounts.project;
    let previous_authority = project.authority;
    project.authority = pending;
    project.pending_authority = None;
    project.updated_at = now;
    checked_inc_u16(&mut project.version)?;

    emit!(ProjectAuthorityTransferred {
        project: project.key(),
        previous_authority,
        new_authority: project.authority,
        version: project.version,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// close_project
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct CloseProject<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        mut,
        close = authority,
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump,
        has_one = authority @ AegisError::Unauthorized
    )]
    pub project: Account<'info, Project>,
}

pub fn handle_close_project(ctx: Context<CloseProject>) -> Result<()> {
    require!(
        ctx.accounts.project.status == ProjectStatus::Closed,
        AegisError::ProjectNotClosed
    );

    emit!(ProjectClosed {
        project: ctx.accounts.project.key(),
        mint: ctx.accounts.project.mint,
        authority: ctx.accounts.authority.key(),
        timestamp: Clock::get()?.unix_timestamp,
    });

    // Anchor closes the account after the handler returns.
    Ok(())
}

// ---------------------------------------------------------------------------
// Project delegate management
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(wallet: Pubkey, permissions: u8)]
pub struct RegisterProjectAuthority<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump,
        has_one = authority @ AegisError::Unauthorized
    )]
    pub project: Account<'info, Project>,

    #[account(
        init,
        payer = authority,
        space = ProjectDelegate::LEN,
        seeds = [PROJECT_DELEGATE_SEED, project.key().as_ref(), wallet.as_ref()],
        bump
    )]
    pub delegate: Account<'info, ProjectDelegate>,

    pub system_program: Program<'info, System>,
}

pub fn handle_register_project_authority(
    ctx: Context<RegisterProjectAuthority>,
    wallet: Pubkey,
    permissions: u8,
) -> Result<()> {
    require!(
        permissions != 0 && permissions & !VALID_DELEGATE_PERMISSIONS == 0,
        AegisError::InvalidDelegatePermissions
    );
    require_keys_neq!(
        wallet,
        ctx.accounts.project.authority,
        AegisError::AuthorityUnchanged
    );

    let now = Clock::get()?.unix_timestamp;
    let delegate = &mut ctx.accounts.delegate;
    delegate.project = ctx.accounts.project.key();
    delegate.wallet = wallet;
    delegate.permissions = permissions;
    delegate.granted_at = now;
    delegate.bump = ctx.bumps.delegate;

    emit!(ProjectDelegateRegistered {
        project: delegate.project,
        wallet,
        permissions,
        timestamp: now,
    });

    Ok(())
}

#[derive(Accounts)]
pub struct RevokeProjectAuthority<'info> {
    #[account(mut)]
    pub authority: Signer<'info>,

    #[account(
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump,
        has_one = authority @ AegisError::Unauthorized
    )]
    pub project: Account<'info, Project>,

    #[account(
        mut,
        close = authority,
        seeds = [
            PROJECT_DELEGATE_SEED,
            project.key().as_ref(),
            delegate.wallet.as_ref()
        ],
        bump = delegate.bump,
        has_one = project @ AegisError::Unauthorized
    )]
    pub delegate: Account<'info, ProjectDelegate>,
}

pub fn handle_revoke_project_authority(ctx: Context<RevokeProjectAuthority>) -> Result<()> {
    emit!(ProjectDelegateRevoked {
        project: ctx.accounts.project.key(),
        wallet: ctx.accounts.delegate.wallet,
        timestamp: Clock::get()?.unix_timestamp,
    });
    Ok(())
}
