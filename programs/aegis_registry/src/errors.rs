use anchor_lang::prelude::*;

#[error_code]
pub enum AegisError {
    // --- Authorization ---
    #[msg("Signer is not authorized to perform this operation.")]
    Unauthorized,
    #[msg("Protocol is paused by the administrator.")]
    ProtocolPaused,
    #[msg("Caller is not the pending protocol administrator.")]
    InvalidPendingAdmin,
    #[msg("No protocol administrator transfer is pending.")]
    NoPendingAdmin,
    #[msg("New administrator must differ from the current administrator.")]
    AdminUnchanged,
    #[msg("Caller is not the pending project authority.")]
    InvalidPendingAuthority,
    #[msg("No project authority transfer is pending.")]
    NoPendingAuthority,
    #[msg("New project authority must differ from the current authority.")]
    AuthorityUnchanged,
    #[msg("Project delegate lacks the required permission.")]
    MissingDelegatePermission,
    #[msg("Delegate permissions must be a non-empty subset of known permissions.")]
    InvalidDelegatePermissions,

    // --- Protocol configuration ---
    #[msg("Attestation TTL is outside the supported range.")]
    InvalidAttestationTtl,
    #[msg("Pause reason code is invalid.")]
    InvalidPauseReason,

    // --- Project registry ---
    #[msg("Project name must be non-empty, within bounds, and contain no control characters.")]
    InvalidProjectName,
    #[msg("Project symbol must be non-empty, within bounds, and contain no control characters.")]
    InvalidProjectSymbol,
    #[msg("Metadata URI is too long.")]
    MetadataUriTooLong,
    #[msg("Metadata URI must use https, http, ipfs, or ar scheme.")]
    InvalidMetadataUri,
    #[msg("Mint account is not a supported SPL Token or Token-2022 mint.")]
    InvalidMint,
    #[msg("Project is closed and can no longer be modified.")]
    ProjectClosed,
    #[msg("Project status transition is not permitted for this caller.")]
    InvalidStatusTransition,
    #[msg("Project must be marked Closed before it can be closed.")]
    ProjectNotClosed,

    // --- Reactions ---
    #[msg("Reaction kind must be Safe, Rug, or Neutral.")]
    InvalidReaction,
    #[msg("Project is not accepting community reactions in its current status.")]
    ProjectNotReactive,
    #[msg("Reaction was already recorded with this kind.")]
    ReactionUnchanged,
    #[msg("Aggregate reaction counter underflow.")]
    ReactionCounterUnderflow,

    // --- Attesters ---
    #[msg("Attester category bitmask must be non-empty and contain only known categories.")]
    InvalidAttesterCategories,
    #[msg("Attester is not registered.")]
    AttesterNotRegistered,
    #[msg("Attester is inactive or revoked.")]
    AttesterInactive,
    #[msg("Attester is not authorized for this assessment category.")]
    UnauthorizedCategory,
    #[msg("Replacement attester must differ from the previous attester.")]
    AttesterUnchanged,

    // --- Attestations ---
    #[msg("Confidence must be between 0 and 100.")]
    InvalidConfidence,
    #[msg("Attestation expiry must be in the future and within the protocol maximum TTL.")]
    InvalidExpiry,
    #[msg("Attestation has already been revoked.")]
    AttestationRevoked,
    #[msg("Assessment hash must be a non-zero 32-byte commitment.")]
    InvalidAssessmentHash,
    #[msg("Attestation does not belong to the supplied project.")]
    AttestationProjectMismatch,

    // --- Arithmetic ---
    #[msg("Arithmetic overflow detected.")]
    MathOverflow,
}
