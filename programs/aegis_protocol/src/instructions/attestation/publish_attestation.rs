use anchor_lang::prelude::*;

use crate::constants::ATTESTATION_SEED;
use crate::errors::AegisError;
use crate::events::AttestationPublished;
use crate::state::{TokenAttestation, Verdict};

#[derive(Accounts)]
pub struct CreateAttestation<'info> {
    #[account(mut)]
    pub attester: Signer<'info>,

    /// CHECK: Target token mint or protocol address used strictly as PDA seed.
    pub mint: UncheckedAccount<'info>,

    #[account(
        init,
        payer = attester,
        space = 8 + TokenAttestation::INIT_SPACE,
        seeds = [ATTESTATION_SEED, mint.key().as_ref()],
        bump
    )]
    pub attestation: Account<'info, TokenAttestation>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateAttestation<'info> {
    pub attester: Signer<'info>,

    /// CHECK: Target token mint or protocol address matching existing attestation.
    pub mint: UncheckedAccount<'info>,

    #[account(
        mut,
        has_one = attester @ AegisError::UnauthorizedAttester,
        has_one = mint @ AegisError::AttestationMismatch,
        seeds = [ATTESTATION_SEED, mint.key().as_ref()],
        bump = attestation.bump
    )]
    pub attestation: Account<'info, TokenAttestation>,
}

fn write_attestation_fields(
    attestation: &mut Account<TokenAttestation>,
    mint: Pubkey,
    attester: Pubkey,
    trust_score: u8,
    verdict: Verdict,
    flags_bitmask: u32,
    evidence_hash: [u8; 32],
    bump: u8,
) -> Result<()> {
    require!(trust_score <= 100, AegisError::InvalidTrustScore);

    let updated_at = Clock::get()?.unix_timestamp;
    attestation.mint = mint;
    attestation.attester = attester;
    attestation.trust_score = trust_score;
    attestation.verdict = verdict;
    attestation.flags_bitmask = flags_bitmask;
    attestation.evidence_hash = evidence_hash;
    attestation.updated_at = updated_at;
    attestation.bump = bump;
    attestation._reserved = [0; 32];

    emit!(AttestationPublished {
        attestation: attestation.key(),
        mint,
        attester,
        trust_score,
        verdict,
        flags_bitmask,
        evidence_hash,
        updated_at,
    });

    Ok(())
}

pub fn handle_create_attestation(
    ctx: Context<CreateAttestation>,
    trust_score: u8,
    verdict: Verdict,
    flags_bitmask: u32,
    evidence_hash: [u8; 32],
) -> Result<()> {
    let mint = ctx.accounts.mint.key();
    let attester = ctx.accounts.attester.key();
    let bump = ctx.bumps.attestation;
    write_attestation_fields(
        &mut ctx.accounts.attestation,
        mint,
        attester,
        trust_score,
        verdict,
        flags_bitmask,
        evidence_hash,
        bump,
    )
}

pub fn handle_update_attestation(
    ctx: Context<UpdateAttestation>,
    trust_score: u8,
    verdict: Verdict,
    flags_bitmask: u32,
    evidence_hash: [u8; 32],
) -> Result<()> {
    let mint = ctx.accounts.mint.key();
    let attester = ctx.accounts.attester.key();
    let bump = ctx.accounts.attestation.bump;
    write_attestation_fields(
        &mut ctx.accounts.attestation,
        mint,
        attester,
        trust_score,
        verdict,
        flags_bitmask,
        evidence_hash,
        bump,
    )
}
