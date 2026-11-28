use anchor_lang::prelude::*;

#[account]
#[derive(InitSpace)]
pub struct ProjectPost {
    pub author: Pubkey,
    pub token_mint: Pubkey,
    pub post_id: u64,
    #[max_len(200)]
    pub metadata_uri: String,
    pub trust_score: u8,
    pub bullish_votes: u64,
    pub rug_flags: u64,
    pub created_at: i64,
    pub bump: u8,
}

#[account]
#[derive(InitSpace)]
pub struct UserReaction {
    pub reactor: Pubkey,
    pub post: Pubkey,
    pub reaction_type: u8,
    pub bump: u8,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn explicit_account_sizes_match_init_space() {
        // 32 (author) + 32 (token_mint) + 8 (post_id) + (4 + 200) (metadata_uri)
        // + 1 (trust_score) + 8 (bullish_votes) + 8 (rug_flags) + 8 (created_at) + 1 (bump)
        assert_eq!(ProjectPost::INIT_SPACE, 302);
        // 32 (reactor) + 32 (post) + 1 (reaction_type) + 1 (bump)
        assert_eq!(UserReaction::INIT_SPACE, 66);
    }
}
