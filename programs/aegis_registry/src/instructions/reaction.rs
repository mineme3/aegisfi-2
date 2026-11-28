use anchor_lang::prelude::*;

use crate::constants::{PROJECT_SEED, PROTOCOL_SEED, REACTION_SEED};
use crate::errors::AegisError;
use crate::events::{ReactionSubmitted, ReactionUpdated};
use crate::instructions::{checked_inc_u64, require_not_paused};
use crate::state::{Project, ProjectReaction, ProjectStatus, ProtocolConfig, ReactionKind};

// ---------------------------------------------------------------------------
// submit_reaction
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct SubmitReaction<'info> {
    #[account(mut)]
    pub voter: Signer<'info>,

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
        init,
        payer = voter,
        space = ProjectReaction::LEN,
        seeds = [REACTION_SEED, project.key().as_ref(), voter.key().as_ref()],
        bump
    )]
    pub reaction: Account<'info, ProjectReaction>,

    pub system_program: Program<'info, System>,
}

pub fn handle_submit_reaction(ctx: Context<SubmitReaction>, kind: ReactionKind) -> Result<()> {
    require_not_paused(&ctx.accounts.config)?;

    let project = &mut ctx.accounts.project;
    require!(
        project.status == ProjectStatus::Active,
        AegisError::ProjectNotReactive
    );

    let now = Clock::get()?.unix_timestamp;
    apply_reaction_delta(project, None, Some(kind))?;

    let voter = ctx.accounts.voter.key();
    let reaction = &mut ctx.accounts.reaction;
    reaction.project = project.key();
    reaction.voter = voter;
    reaction.kind = kind;
    reaction.weight = 1;
    reaction.created_at = now;
    reaction.updated_at = now;
    reaction.bump = ctx.bumps.reaction;

    emit!(ReactionSubmitted {
        project: project.key(),
        voter,
        kind,
        weight: reaction.weight,
        safe_reactions: project.safe_reactions,
        rug_reactions: project.rug_reactions,
        neutral_reactions: project.neutral_reactions,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// update_reaction
// ---------------------------------------------------------------------------

#[derive(Accounts)]
pub struct UpdateReaction<'info> {
    pub voter: Signer<'info>,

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
        seeds = [
            REACTION_SEED,
            project.key().as_ref(),
            voter.key().as_ref()
        ],
        bump = reaction.bump,
        has_one = project @ AegisError::Unauthorized,
        has_one = voter @ AegisError::Unauthorized
    )]
    pub reaction: Account<'info, ProjectReaction>,
}

pub fn handle_update_reaction(ctx: Context<UpdateReaction>, kind: ReactionKind) -> Result<()> {
    require_not_paused(&ctx.accounts.config)?;

    let project = &mut ctx.accounts.project;
    require!(
        project.status == ProjectStatus::Active,
        AegisError::ProjectNotReactive
    );

    let reaction = &mut ctx.accounts.reaction;
    let previous_kind = reaction.kind;
    require!(kind != previous_kind, AegisError::ReactionUnchanged);

    apply_reaction_delta(project, Some(previous_kind), Some(kind))?;

    let now = Clock::get()?.unix_timestamp;
    reaction.kind = kind;
    reaction.updated_at = now;

    emit!(ReactionUpdated {
        project: project.key(),
        voter: reaction.voter,
        previous_kind,
        new_kind: kind,
        safe_reactions: project.safe_reactions,
        rug_reactions: project.rug_reactions,
        neutral_reactions: project.neutral_reactions,
        timestamp: now,
    });

    Ok(())
}

// ---------------------------------------------------------------------------
// Aggregate accounting
// ---------------------------------------------------------------------------

fn apply_reaction_delta(
    project: &mut Project,
    remove: Option<ReactionKind>,
    add: Option<ReactionKind>,
) -> Result<()> {
    if let Some(kind) = remove {
        let counter = counter_for(project, kind);
        *counter = counter
            .checked_sub(1)
            .ok_or(AegisError::ReactionCounterUnderflow)?;
    }
    if let Some(kind) = add {
        checked_inc_u64(counter_for(project, kind))?;
    }
    Ok(())
}

fn counter_for(project: &mut Project, kind: ReactionKind) -> &mut u64 {
    match kind {
        ReactionKind::Safe => &mut project.safe_reactions,
        ReactionKind::Rug => &mut project.rug_reactions,
        ReactionKind::Neutral => &mut project.neutral_reactions,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn project() -> Project {
        Project {
            authority: Pubkey::default(),
            pending_authority: None,
            mint: Pubkey::default(),
            name: "Aegis".into(),
            symbol: "AEGIS".into(),
            metadata_uri: "https://aegisfi.xyz/p.json".into(),
            status: ProjectStatus::Active,
            created_at: 0,
            updated_at: 0,
            update_count: 0,
            version: 1,
            safe_reactions: 1,
            rug_reactions: 0,
            neutral_reactions: 0,
            attestation_count: 0,
            current_attestation: None,
            bump: 255,
            _reserved: [0; 32],
        }
    }

    #[test]
    fn reaction_delta_moves_exactly_one_vote() {
        let mut p = project();
        apply_reaction_delta(&mut p, Some(ReactionKind::Safe), Some(ReactionKind::Rug)).unwrap();
        assert_eq!(p.safe_reactions, 0);
        assert_eq!(p.rug_reactions, 1);
        assert_eq!(p.neutral_reactions, 0);
    }

    #[test]
    fn reaction_underflow_is_rejected() {
        let mut p = project();
        assert!(apply_reaction_delta(&mut p, Some(ReactionKind::Rug), None).is_err());
    }
}
