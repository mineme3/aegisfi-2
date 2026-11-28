#![allow(unexpected_cfgs)]

use anchor_lang::prelude::*;

pub mod constants;
pub mod errors;
pub mod events;
pub mod instructions;
pub mod state;

use instructions::*;
use state::{AssessmentCategory, ProjectStatus, ReactionKind, RiskLevel};

declare_id!("9rYEu9SRR4wHLVL3Gt3nakypUFXyvmTQknjEr2LWe8xi");

/// AegisFi Security Intelligence Registry.
///
/// This program is the on-chain trust substrate for AegisFi 2.0. It stores
/// compact project identities, community reaction aggregates, authorized
/// attesters, and append-only cryptographically committed security
/// attestations. Narrative assessments, model output, and evidence documents
/// live off-chain and are bound to on-chain state through `assessment_hash`.
///
/// It deliberately does not expose a single "trust score". AI assessment,
/// community reputation, and attester-signed findings are distinct signals.
#[program]
pub mod aegis_registry {
    use super::*;

    // --- Protocol administration ---

    pub fn initialize_protocol(
        ctx: Context<InitializeProtocol>,
        max_attestation_ttl: Option<i64>,
    ) -> Result<()> {
        handle_initialize_protocol(ctx, max_attestation_ttl)
    }

    pub fn update_protocol_config(
        ctx: Context<UpdateProtocolConfig>,
        max_attestation_ttl: i64,
    ) -> Result<()> {
        handle_update_protocol_config(ctx, max_attestation_ttl)
    }

    pub fn pause_protocol(ctx: Context<PauseProtocol>, reason: u8) -> Result<()> {
        handle_pause_protocol(ctx, reason)
    }

    pub fn resume_protocol(ctx: Context<ResumeProtocol>) -> Result<()> {
        handle_resume_protocol(ctx)
    }

    pub fn transfer_protocol_admin(
        ctx: Context<TransferProtocolAdmin>,
        new_admin: Pubkey,
    ) -> Result<()> {
        handle_transfer_protocol_admin(ctx, new_admin)
    }

    pub fn accept_protocol_admin(ctx: Context<AcceptProtocolAdmin>) -> Result<()> {
        handle_accept_protocol_admin(ctx)
    }

    // --- Project registry ---

    pub fn register_project(
        ctx: Context<RegisterProject>,
        name: String,
        symbol: String,
        metadata_uri: String,
    ) -> Result<()> {
        handle_register_project(ctx, name, symbol, metadata_uri)
    }

    pub fn update_project_metadata(
        ctx: Context<UpdateProjectMetadata>,
        metadata_uri: String,
    ) -> Result<()> {
        handle_update_project_metadata(ctx, metadata_uri)
    }

    pub fn delegate_update_project_metadata(
        ctx: Context<DelegateUpdateProjectMetadata>,
        metadata_uri: String,
    ) -> Result<()> {
        handle_delegate_update_project_metadata(ctx, metadata_uri)
    }

    pub fn update_project_status(
        ctx: Context<UpdateProjectStatus>,
        new_status: ProjectStatus,
    ) -> Result<()> {
        handle_update_project_status(ctx, new_status)
    }

    pub fn transfer_project_authority(
        ctx: Context<TransferProjectAuthority>,
        new_authority: Pubkey,
    ) -> Result<()> {
        handle_transfer_project_authority(ctx, new_authority)
    }

    pub fn accept_project_authority(ctx: Context<AcceptProjectAuthority>) -> Result<()> {
        handle_accept_project_authority(ctx)
    }

    pub fn close_project(ctx: Context<CloseProject>) -> Result<()> {
        handle_close_project(ctx)
    }

    pub fn register_project_authority(
        ctx: Context<RegisterProjectAuthority>,
        wallet: Pubkey,
        permissions: u8,
    ) -> Result<()> {
        handle_register_project_authority(ctx, wallet, permissions)
    }

    pub fn revoke_project_authority(ctx: Context<RevokeProjectAuthority>) -> Result<()> {
        handle_revoke_project_authority(ctx)
    }

    // --- Community reputation ---

    pub fn submit_reaction(ctx: Context<SubmitReaction>, kind: ReactionKind) -> Result<()> {
        handle_submit_reaction(ctx, kind)
    }

    pub fn update_reaction(ctx: Context<UpdateReaction>, kind: ReactionKind) -> Result<()> {
        handle_update_reaction(ctx, kind)
    }

    // --- Attester registry ---

    pub fn register_attester(
        ctx: Context<RegisterAttester>,
        wallet: Pubkey,
        categories: u16,
    ) -> Result<()> {
        handle_register_attester(ctx, wallet, categories)
    }

    pub fn update_attester(
        ctx: Context<UpdateAttester>,
        categories: u16,
        active: bool,
    ) -> Result<()> {
        handle_update_attester(ctx, categories, active)
    }

    pub fn revoke_attester(ctx: Context<RevokeAttester>) -> Result<()> {
        handle_revoke_attester(ctx)
    }

    pub fn rotate_attester(
        ctx: Context<RotateAttester>,
        new_wallet: Pubkey,
    ) -> Result<()> {
        handle_rotate_attester(ctx, new_wallet)
    }

    // --- Security attestations ---

    pub fn submit_attestation(
        ctx: Context<SubmitAttestation>,
        assessment_hash: [u8; 32],
        category: AssessmentCategory,
        risk_level: RiskLevel,
        confidence: u8,
        expires_at: i64,
    ) -> Result<()> {
        handle_submit_attestation(
            ctx,
            assessment_hash,
            category,
            risk_level,
            confidence,
            expires_at,
        )
    }

    pub fn revoke_attestation(ctx: Context<RevokeAttestation>) -> Result<()> {
        handle_revoke_attestation(ctx)
    }
}
