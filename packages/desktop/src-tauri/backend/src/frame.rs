use serde::Serialize;

use crate::Result;

/// Puts JSON details in front of binary contents, since a command's answer is either JSON or binary.
///
/// The details' length comes first, as a little-endian u32.
pub fn frame(details: &impl Serialize, contents: &[u8]) -> Result<Vec<u8>> {
    let json = serde_json::to_vec(details)?;
    let json_length = json.len() as u32;
    Ok([&json_length.to_le_bytes(), json.as_slice(), contents].concat())
}
