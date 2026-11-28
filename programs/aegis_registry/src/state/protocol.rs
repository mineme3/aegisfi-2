use anchor_lang::prelude::*;

/// Global protocol configuration. Exactly one account exists, at
/// `["protocol"]`.
///
/// Privileged fields are deliberately minimal and every mutation emits an
/// event. There is no field that lets the administrator rewrite project
/// authority, community reactions, or existing attestations.
#[account]
#[derive(InitSpace)]
pub struct ProtocolConfig {
    /// Current administrator. Can pause the protocol, manage attesters, and
    /// update bounded configuration. Cannot alter project or attestation data.
    pub admin: Pubkey,
    /// Two-step admin transfer target. `None` when no transfer is pending.
    pub pending_admin: Option<Pubkey>,
    /// Emergency pause. Blocks all mutating instructions except protocol
    /// administration and project closure.
    pub paused: bool,
    /// Last pause reason code (0 when never paused / resumed).
    pub pause_reason: u8,
    /// Maximum accepted attestation lifetime, in seconds.
    pub max_attestation_ttl: i64,
    /// Monotonic configuration/protocol version.
    pub protocol_version: u16,
    /// Number of registered projects (monotonic, never decremented).
    pub total_projects: u64,
    /// Number of attestations ever created (monotonic).
    pub total_attestations: u64,
    pub bump: u8,
    pub _reserved: [u8; 64],
}

impl ProtocolConfig {
    pub const LEN: usize = 8 + ProtocolConfig::INIT_SPACE;
}
