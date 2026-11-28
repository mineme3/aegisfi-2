use anchor_lang::prelude::*;

use crate::constants::{MAX_METADATA_URI_LEN, PROJECT_POST_SEED};
use crate::errors::AegisError;
use crate::events::{PostCreated, TrustScoreUpdated};
use crate::state::ProjectPost;

#[derive(Accounts)]
#[instruction(post_id: u64)]
pub struct CreateProjectPost<'info> {
    #[account(mut)]
    pub author: Signer<'info>,

    #[account(
        init,
        payer = author,
        space = 8 + ProjectPost::INIT_SPACE,
        seeds = [PROJECT_POST_SEED, author.key().as_ref(), &post_id.to_le_bytes()],
        bump
    )]
    pub post: Account<'info, ProjectPost>,

    pub system_program: Program<'info, System>,
}

#[derive(Accounts)]
pub struct UpdateTrustScore<'info> {
    pub author: Signer<'info>,

    #[account(
        mut,
        has_one = author,
        seeds = [PROJECT_POST_SEED, post.author.as_ref(), &post.post_id.to_le_bytes()],
        bump = post.bump
    )]
    pub post: Account<'info, ProjectPost>,
}

pub fn validate_post_inputs(metadata_uri: &str, trust_score: u8) -> Result<()> {
    require!(
        metadata_uri.len() <= MAX_METADATA_URI_LEN,
        AegisError::UriTooLong
    );
    require!(trust_score <= 100, AegisError::InvalidTrustScore);
    Ok(())
}

pub fn handle_create_project_post(
    ctx: Context<CreateProjectPost>,
    post_id: u64,
    token_mint: Pubkey,
    metadata_uri: String,
    trust_score: u8,
) -> Result<()> {
    validate_post_inputs(&metadata_uri, trust_score)?;

    let created_at = Clock::get()?.unix_timestamp;
    let author = ctx.accounts.author.key();
    let post = &mut ctx.accounts.post;

    post.author = author;
    post.token_mint = token_mint;
    post.post_id = post_id;
    post.metadata_uri = metadata_uri.clone();
    post.trust_score = trust_score;
    post.bullish_votes = 0;
    post.rug_flags = 0;
    post.created_at = created_at;
    post.bump = ctx.bumps.post;

    emit!(PostCreated {
        post: post.key(),
        author,
        token_mint,
        post_id,
        metadata_uri,
        trust_score,
        created_at,
    });

    Ok(())
}

pub fn handle_update_trust_score(
    ctx: Context<UpdateTrustScore>,
    new_score: u8,
) -> Result<()> {
    require!(new_score <= 100, AegisError::InvalidTrustScore);

    let post = &mut ctx.accounts.post;
    let old_score = post.trust_score;
    post.trust_score = new_score;

    emit!(TrustScoreUpdated {
        post: post.key(),
        author: post.author,
        old_score,
        new_score,
    });

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn validates_uri_length_and_trust_score() {
        assert!(validate_post_inputs("https://arweave.net/post.json", 85).is_ok());
        assert!(validate_post_inputs(&"a".repeat(200), 100).is_ok());
        assert!(validate_post_inputs(&"a".repeat(201), 50).is_err());
        assert!(validate_post_inputs("https://aegisfi.xyz/meta.json", 101).is_err());
    }
}
