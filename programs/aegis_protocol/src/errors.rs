use anchor_lang::prelude::*;

#[error_code]
pub enum AegisError {
    #[msg("Trust score must be between 0 and 100.")]
    InvalidTrustScore,
    #[msg("Amount must be greater than zero.")]
    InvalidAmount,
    #[msg("Daily spend limit must be greater than zero.")]
    InvalidDailyLimit,
    #[msg("Vault is currently paused by its owner.")]
    VaultPaused,
    #[msg("Blocked by AegisFi on-chain firewall: target trust score is below vault policy or marked Block.")]
    FirewallBlocked,
    #[msg("Payout exceeds the vault daily spend limit.")]
    DailyLimitExceeded,
    #[msg("Insufficient spendable SOL in vault while preserving rent exemption.")]
    InsufficientVaultBalance,
    #[msg("Arithmetic overflow detected.")]
    MathOverflow,
    #[msg("Attestation does not match the target mint.")]
    AttestationMismatch,
    #[msg("Destination cannot be the vault PDA itself.")]
    InvalidDestination,
    #[msg("Only the original attester may update this attestation.")]
    UnauthorizedAttester,
    #[msg("Metadata URI exceeds 200 characters.")]
    UriTooLong,
    #[msg("Reaction type must be 1 (Safe/Bullish) or 2 (Rug/Warning).")]
    InvalidReaction,
}
