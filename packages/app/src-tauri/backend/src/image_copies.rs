use std::{fs, io::Write, path::PathBuf};

use crate::{Error, Result};

/// Only images, so a site can't get a program or a web page opened by calling it one.
const EXTENSIONS: [(&str, &str); 10] = [
    ("image/apng", ".png"),
    ("image/avif", ".avif"),
    ("image/bmp", ".bmp"),
    ("image/gif", ".gif"),
    ("image/jpeg", ".jpg"),
    ("image/png", ".png"),
    ("image/svg+xml", ".svg"),
    ("image/tiff", ".tiff"),
    ("image/webp", ".webp"),
    ("image/x-icon", ".ico"),
];

/// Copies of saved images for other apps to open, which need a file with an extension.
pub struct ImageCopies {
    folder: PathBuf,
}

impl ImageCopies {
    /// Deletes the copies from last time. Until now, another app may still have been showing one.
    pub fn start_empty(folder: PathBuf) -> Result<Self> {
        if folder.exists() {
            fs::remove_dir_all(&folder)?;
        }
        fs::create_dir_all(&folder)?;
        Ok(Self { folder })
    }

    pub fn save(&self, media_type: &str, contents: &[u8]) -> Result<PathBuf> {
        let essence = media_type.split(';').next().unwrap_or_default().trim().to_ascii_lowercase();
        let known = EXTENSIONS.iter().find(|(known_type, _)| *known_type == essence);
        let (_, extension) = known.ok_or_else(|| Error::NotAnImage(media_type.to_owned()))?;

        let mut copy = tempfile::Builder::new().prefix("image-").suffix(extension).tempfile_in(&self.folder)?;
        copy.write_all(contents)?;
        let (_, path) = copy.keep().map_err(|failure| failure.error)?;
        Ok(path)
    }
}
