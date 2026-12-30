use std::{
    fs,
    io::{ErrorKind, Write},
    path::{Path, PathBuf},
};

use serde::Deserialize;
use sha2::{Digest, Sha256};
use tempfile::NamedTempFile;

use crate::{Error, Result};

const FIXED_NAMES: [&str; 3] = ["feed.html", "site.html", "site.pdf"];
const IMAGE_PREFIX: &str = "image-";
const IMAGE_HASH_LENGTH: usize = 64;

/// Identifies a post without its library id, which can point elsewhere after restoring a snapshot.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ContentKey {
    pub feed_url: String,
    pub guid: String,
}

/// Keeps each post's files in a folder of its own.
pub struct ContentFolder {
    root: PathBuf,
}

impl ContentFolder {
    pub fn new(root: PathBuf) -> Self {
        Self { root }
    }

    /// Returns None when there's no such file.
    pub fn read(&self, key: &ContentKey, name: &str) -> Result<Option<Vec<u8>>> {
        match fs::read(self.file_path(key, name)?) {
            Ok(contents) => Ok(Some(contents)),
            Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
            Err(error) => Err(error.into()),
        }
    }

    pub fn write(&self, key: &ContentKey, name: &str, contents: &[u8]) -> Result<()> {
        write_whole(&self.file_path(key, name)?, contents)
    }

    /// Does nothing when there's no such file.
    pub fn delete(&self, key: &ContentKey, name: &str) -> Result<()> {
        match fs::remove_file(self.file_path(key, name)?) {
            Err(error) if error.kind() != ErrorKind::NotFound => Err(error.into()),
            _ => Ok(()),
        }
    }

    fn file_path(&self, ContentKey { feed_url, guid }: &ContentKey, name: &str) -> Result<PathBuf> {
        if !is_content_file(name) {
            return Err(Error::ContentFileName(name.to_owned()));
        }
        // Guids can be anything, including text that's too long for a file name or that leads to another folder.
        let identity = serde_json::to_string(&[feed_url, guid])?;
        let folder = hex::encode(Sha256::digest(identity));
        Ok(self.root.join(folder).join(name))
    }
}

fn is_content_file(name: &str) -> bool {
    let is_image = name.strip_prefix(IMAGE_PREFIX).is_some_and(|hash| {
        let is_hex = hash.bytes().all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'));
        hash.len() == IMAGE_HASH_LENGTH && is_hex
    });
    is_image || FIXED_NAMES.contains(&name)
}

/// Writes under another name first, so an interruption can't leave part of a file that looks complete.
fn write_whole(path: &Path, contents: &[u8]) -> Result<()> {
    let folder = path.parent().unwrap_or(Path::new(""));
    fs::create_dir_all(folder)?;
    let mut partial = NamedTempFile::with_suffix_in(".partial", folder)?;
    partial.write_all(contents)?;
    partial.persist(path).map_err(|failure| failure.error)?;
    Ok(())
}
