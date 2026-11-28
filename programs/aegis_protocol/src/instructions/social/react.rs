use anchor_lang::prelude::*;

use crate::constants::{
    PROJECT_POST_SEED, REACTION_RUG_WARNING, REACTION_SAFE_BULLISH, REACTION_SEED,
};
use crate::errors::AegisError;
use crate::events::PostReacted;
use crate::state::{ProjectPost, UserReaction};

#[derive(Accounts)]
pub struct ReactToPost<'info> {
    #[account(mut)]
    pub reactor: Signer<'info>,

    #[account(
        mut,
        seeds = [PROJECT_POST_SEED, post.author.as_ref(), &post.post_id.to_le_bytes()],
        bump = post.bump
    )]
    pub post: Account<'info, ProjectPost>,

    #[account(
        init,
        payer = reactor,
        space = 8 + UserReaction::INIT_SPACE,
        seeds = [REACTION_SEED, post.key().as_ref(), reactor.key().as_ref()],
        bump
    )]
    pub reaction: Account<'info, UserReaction>,

    pub system_program: Program<'info, System>,
}

pub fn validate_reaction_type(reaction_type: u8) -> Result<()> {
    require!(
        reaction_type == REACTION_SAFE_BULLISH || reaction_type == REACTION_RUG_WARNING,
        AegisError::InvalidReaction
    );
    Ok(())
}

pub fn handle_react_to_post(ctx: Context<ReactToPost>, reaction_type: u8) -> Result<()> {
    validate_reaction_type(reaction_type)?;

    let post = &mut ctx.accounts.post;
    if reaction_type == REACTION_SAFE_BULLISH {
        post.bullish_votes = post
            .bullish_votes
            .checked_add(1)
            .ok_or(AegisError::MathOverflow)?;
    } else {
        post.rug_flags = post
            .rug_flags
            .checked_add(1)
            .ok_or(AegisError::MathOverflow)?;
    }

    let reactor = ctx.accounts.reactor.key();
    let reaction = &mut ctx.accounts.reaction;
    reaction.reactor = reactor;
    reaction.post = post.key();
    reaction.reaction_type = reaction_type;
    reaction.bump = ctx.bumps.reaction;

    emit!(PostReacted {
        post: post.key(),
        reactor,
        reaction_type,
        bullish_votes: post.bullish_votes,
        rug_flags: post.rug_flags,
    });

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_reaction_types() {
        assert!(validate_reaction_type(REACTION_SAFE_BULLISH).is_ok());
        assert!(validate_reaction_type(REACTION_RUG_WARNING).is_ok());
        assert!(validate_reaction_type(0).is_err());
        assert!(validate_reaction_type(3).is_err());
    }
}
