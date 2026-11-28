use anchor_lang::prelude::*;

// ---------------------------------------------------------------------------
// PDA seeds
// ---------------------------------------------------------------------------

pub const PROTOCOL_SEED: &[u8] = b"protocol";
pub const PROJECT_SEED: &[u8] = b"project";
pub const PROJECT_DELEGATE_SEED: &[u8] = b"project_delegate";
pub const REACTION_SEED: &[u8] = b"reaction";
pub const ATTESTER_SEED: &[u8] = b"attester";
pub const ATTESTATION_SEED: &[u8] = b"attestation";

// ---------------------------------------------------------------------------
// Bounds
// ---------------------------------------------------------------------------

pub const MAX_PROJECT_NAME_LEN: usize = 32;
pub const MAX_PROJECT_SYMBOL_LEN: usize = 10;
pub const MAX_METADATA_URI_LEN: usize = 200;

pub const SECONDS_PER_DAY: i64 = 86_400;
pub const MIN_ATTESTATION_TTL: i64 = 60; // one minute
pub const MAX_ATTESTATION_TTL: i64 = 365 * SECONDS_PER_DAY; // one year
pub const DEFAULT_ATTESTATION_TTL: i64 = 30 * SECONDS_PER_DAY;

pub const MAX_CONFIDENCE: u8 = 100;

/// Number of variants in `AssessmentCategory` (used to bound category bitmasks).
pub const ASSESSMENT_CATEGORY_COUNT: u8 = 9;
/// All valid category bits (nine categories fit in a `u16`).
pub const ASSESSMENT_CATEGORY_MASK: u16 = (1u16 << ASSESSMENT_CATEGORY_COUNT) - 1;

// ---------------------------------------------------------------------------
// Project delegate permissions (role-based authorization)
// ---------------------------------------------------------------------------

/// Delegates may currently update project metadata only. Status changes and
/// closure remain with the project authority and protocol admin.
pub const PERMISSION_UPDATE_METADATA: u8 = 1 << 0;
pub const VALID_DELEGATE_PERMISSIONS: u8 = PERMISSION_UPDATE_METADATA;
