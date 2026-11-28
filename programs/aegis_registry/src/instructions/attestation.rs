use anchor_lang::prelude::*;

use crate::constants::{
    ATTESTATION_SEED, ATTESTER_SEED, MAX_CONFIDENCE, PROJECT_SEED, PROTOCOL_SEED,
};
use crate::errors::AegisError;
use crate::events::{AttestationCreated, AttestationRevoked};
use crate::instructions::{
    checked_inc_u32, checked_inc_u64, require_not_paused,
};
use crate::state::{
    AssessmentCategory, Attestation, Attester, Project, ProjectStatus, ProtocolConfig, RiskLevel,
};

pub const ATTESTATION_SCHEMA_VERSION: u16 = 1;

// ---------------------------------------------------------------------------
// submit_attestation
// ---------------------------------------------------------------------------

#[derive(Accounts)]
#[instruction(
    assessment_hash: [u8; 32],
    category: AssessmentCategory,
    risk_level: RiskLevel,
    confidence: u8,
    expires_at: i64
)]
pub struct SubmitAttestation<'info> {
    #[account(mut)]
    pub attester: Signer<'info>,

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
        mut,
        seeds = [ATTESTER_SEED, attester.key().as_ref()],
        bump = attester_record.bump,
        constraint = attester_record.wallet == attester.key() @ AegisError::AttesterNotRegistered
    )]
    pub attester_record: Account<'info, Attester>,

    #[account(
        init,
        payer = attester,
        space = Attestation::LEN,
        seeds = [
            ATTESTATION_SEED,
            project.key().as_ref(),
            attester.key().as_ref(),
            &attester_record.attestation_count.to_le_bytes()
        ],
        bump
    )]
    pub attestation: Account<'info, Attestation>,

    pub system_program: Program<'info, System>,
}

pub fn handle_submit_attestation(
    ctx: Context<SubmitAttestation>,
    assessment_hash: [u8; 32],
    category: AssessmentCategory,
    risk_level: RiskLevel,
    confidence: u8,
    expires_at: i64,
) -> Result<()> {
    require_not_paused(&ctx.accounts.config)?;
    require!(
        assessment_hash != [0u8; 32],
        AegisError::InvalidAssessmentHash
    );
    require!(confidence <= MAX_CONFIDENCE, AegisError::InvalidConfidence);
    require!(
        ctx.accounts.project.status == ProjectStatus::Active,
        AegisError::ProjectNotReactive
    );

    let attester_record = &ctx.accounts.attester_record;
    require!(attester_record.active, AegisError::AttesterInactive);
    require!(
        attester_record.can_attest(category),
        AegisError::UnauthorizedCategory
    );

    let now = Clock::get()?.unix_timestamp;
    let max_expiry = now
        .checked_add(ctx.accounts.config.max_attestation_ttl)
        .ok_or(AegisError::MathOverflow)?;
    require!(
        expires_at > now && expires_at <= max_expiry,
        AegisError::InvalidExpiry
    );

    let seq = attester_record.attestation_count;
    let attester = ctx.accounts.attester.key();
    let project_key = ctx.accounts.project.key();

    let attestation = &mut ctx.accounts.attestation;
    attestation.project = project_key;
    attestation.attester = attester;
    attestation.assessment_hash = assessment_hash;
    attestation.category = category;
    attestation.risk_level = risk_level;
    attestation.confidence = confidence;
    attestation.issued_at = now;
    attestation.expires_at = expires_at;
    attestation.revoked = false;
    attestation.revoked_at = 0;
    attestation.seq = seq;
    attestation.version = ATTESTATION_SCHEMA_VERSION;
    attestation.bump = ctx.bumps.attestation;
    attestation._reserved = [0; 32];

    checked_inc_u64(&mut ctx.accounts.attester_record.attestation_count)?;
    checked_inc_u64(&mut ctx.accounts.config.total_attestations)?;

    let project = &mut ctx.accounts.project;
    checked_inc_u32(&mut project.attestation_count)?;
    project.current_attestation = Some(attestation.key());
    project.updated_at = now;

    emit!(AttestationCreated {
        attestation: attestation.key(),
        project: project_key,
        attester,
        assessment_hash,
        category,
        risk_level,
        confidence,
        issued_at: now,
        expires_at,
        seq,
        version: ATTESTATION_SCHEMA_VERSION,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// revoke_attestation
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct RevokeAttestation<'info> {
    pub signer: Signer<'info>,

    #[account(
        seeds = [PROTOCOL_SEED],
        bump = config.bump
    )]
    pub config: Account<'info, ProtocolConfig>,

    #[account(
        seeds = [PROJECT_SEED, project.mint.as_ref()],
        bump = project.bump
    )]
    pub project: Account<'info, Project>,

    #[account(
        mut,
        seeds = [
            ATTESTATION_SEED,
            project.key().as_ref(),
            attestation.attester.as_ref(),
            &attestation.seq.to_le_bytes()
        ],
        bump = attestation.bump,
        has_one = project @ AegisError::AttestationProjectMismatch
    )]
    pub attestation: Account<'info, Attestation>,
}

pub fn handle_revoke_attestation(ctx: Context<RevokeAttestation>) -> Result<()> {
    let signer = ctx.accounts.signer.key();
    let attestation = &ctx.accounts.attestation;

    require!(
        signer == attestation.attester || signer == ctx.accounts.config.admin,
        AegisError::Unauthorized
    );
    require!(!attestation.revoked, AegisError::AttestationRevoked);

    let now = Clock::get()?.unix_timestamp;
    let attestation = &mut ctx.accounts.attestation;
    attestation.revoked = true;
    attestation.revoked_at = now;

    emit!(AttestationRevoked {
        attestation: attestation.key(),
        project: attestation.project,
        attester: attestation.attester,
        revoked_by: signer,
        timestamp: now,
    });

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Attestation {
        Attestation {
            project: Pubkey::default(),
            attester: Pubkey::default(),
            assessment_hash: [7; 32],
            category: AssessmentCategory::Composite,
            risk_level: RiskLevel::High,
            confidence: 80,
            issued_at: 1_000,
            expires_at: 2_000,
            revoked: false,
            revoked_at: 0,
            seq: 0,
            version: ATTESTATION_SCHEMA_VERSION,
            bump: 255,
            _reserved: [0; 32],
        }
    }

    #[test]
    fn validity_requires_not_revoked_and_not_expired() {
        let a = sample();
        assert!(a.is_valid_at(1_500));
        assert!(!a.is_valid_at(2_000));
        assert!(!a.is_valid_at(2_001));

        let mut revoked = sample();
        revoked.revoked = true;
        assert!(!revoked.is_valid_at(1_500));
    }
}
