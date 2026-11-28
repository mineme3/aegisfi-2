use anchor_lang::prelude::*;

use crate::constants::MAX_METADATA_URI_LEN;
use crate::errors::AegisError;
use crate::state::ProtocolConfig;

pub mod attestation;
pub mod attester;
pub mod project;
pub mod protocol;
pub mod reaction;

pub use attestation::*;
pub use attester::*;
pub use project::*;
pub use protocol::*;
pub use reaction::*;

// ---------------------------------------------------------------------------
// Shared validation helpers
// ---------------------------------------------------------------------------

/// Returns true when `s` is non-empty, within `max_len` bytes, and free of
/// ASCII control characters (including NUL, newlines, and escape bytes).
pub fn is_valid_text(s: &str, max_len: usize) -> bool {
    let bytes = s.as_bytes();
    !bytes.is_empty()
        && bytes.len() <= max_len
        && !bytes
            .iter()
            .any(|b| *b < 0x20 || *b == 0x7f)
}

/// Restricts metadata URIs to explicit, non-executable schemes. This blocks
/// `javascript:`, `data:`, and other XSS-prone values at the protocol boundary.
pub fn is_valid_metadata_uri(uri: &str) -> bool {
    let bytes = uri.as_bytes();
    if bytes.is_empty()
        || bytes.len() > MAX_METADATA_URI_LEN
        || bytes
            .iter()
            .any(|b| *b < 0x20 || *b == 0x7f || *b == b' ')
    {
        return false;
    }
    uri.starts_with("https://")
        || uri.starts_with("http://")
        || uri.starts_with("ipfs://")
        || uri.starts_with("ar://")
}

pub fn require_not_paused(config: &ProtocolConfig) -> Result<()> {
    require!(!config.paused, AegisError::ProtocolPaused);
    Ok(())
}

pub fn checked_inc_u64(value: &mut u64) -> Result<()> {
    *value = value.checked_add(1).ok_or(AegisError::MathOverflow)?;
    Ok(())
}

pub fn checked_inc_u32(value: &mut u32) -> Result<()> {
    *value = value.checked_add(1).ok_or(AegisError::MathOverflow)?;
    Ok(())
}

pub fn checked_inc_u16(value: &mut u16) -> Result<()> {
    *value = value.checked_add(1).ok_or(AegisError::MathOverflow)?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::constants::{MAX_PROJECT_NAME_LEN, MAX_PROJECT_SYMBOL_LEN};

    #[test]
    fn text_validation_rejects_empty_controls_and_oversize() {
        assert!(is_valid_text("Aegis", MAX_PROJECT_NAME_LEN));
        assert!(is_valid_text("AEGIS", MAX_PROJECT_SYMBOL_LEN));
        assert!(!is_valid_text("", MAX_PROJECT_NAME_LEN));
        assert!(!is_valid_text("line\nbreak", MAX_PROJECT_NAME_LEN));
        assert!(!is_valid_text("nul\0byte", MAX_PROJECT_NAME_LEN));
        assert!(!is_valid_text(&"a".repeat(33), MAX_PROJECT_NAME_LEN));
        assert!(is_valid_text("Ω Token", MAX_PROJECT_NAME_LEN));
    }

    #[test]
    fn metadata_uri_validation_blocks_active_schemes() {
        assert!(is_valid_metadata_uri("https://aegisfi.xyz/project.json"));
        assert!(is_valid_metadata_uri("ipfs://bafy.../meta.json"));
        assert!(is_valid_metadata_uri("ar://txid"));
        assert!(!is_valid_metadata_uri("javascript:alert(1)"));
        assert!(!is_valid_metadata_uri("data:text/html;base64,AAAA"));
        assert!(!is_valid_metadata_uri("ftp://example.com/meta.json"));
        assert!(!is_valid_metadata_uri(""));
        assert!(!is_valid_metadata_uri("https://aegis fi.xyz"));
        assert!(!is_valid_metadata_uri(&format!(
            "https://{}",
            "a".repeat(MAX_METADATA_URI_LEN)
        )));
    }
}
