pub mod attestation;
pub mod project;
pub mod protocol;

pub use attestation::*;
pub use project::*;
pub use protocol::*;

#[cfg(test)]
mod tests {
    use super::*;
    use anchor_lang::Space;

    #[test]
    fn explicit_account_sizes_match_init_space() {
        // Keep these pinned: they are part of the on-chain ABI and the IDL.
        assert_eq!(ProtocolConfig::INIT_SPACE, 158);
        assert_eq!(Project::INIT_SPACE, 468);
        assert_eq!(ProjectDelegate::INIT_SPACE, 74);
        assert_eq!(ProjectReaction::INIT_SPACE, 84);
        assert_eq!(Attester::INIT_SPACE, 60);
        assert_eq!(Attestation::INIT_SPACE, 167);
    }
}
