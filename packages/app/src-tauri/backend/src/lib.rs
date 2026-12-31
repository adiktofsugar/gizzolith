//! What core leaves to its host: SQLite files, saved content, snapshots, and fetching without CORS.

mod content_folder;
mod frame;
mod image_copies;
mod site_fetcher;
mod snapshot_folder;
mod sqlite_file;

use std::{fs, path::Path, sync::Arc};

pub use content_folder::{ContentFolder, ContentKey};
pub use frame::frame;
pub use image_copies::ImageCopies;
pub use site_fetcher::{FetchedSite, SiteDetails, SiteFetcher, SiteRequest, install_tls_provider};
pub use snapshot_folder::SnapshotFolder;
pub use sqlite_file::{SqlRow, SqlStatement, SqliteFile};

#[derive(Debug, thiserror::Error)]
pub enum Error {
    #[error(transparent)]
    Io(#[from] std::io::Error),
    #[error(transparent)]
    Json(#[from] serde_json::Error),
    #[error(transparent)]
    Sqlite(#[from] rusqlite::Error),
    #[error("SQLite can't store {0}")]
    UnsupportedValue(serde_json::Value),
    #[error("The database has binary data, which can't be passed to the page")]
    BinaryColumn,
    #[error("{0:?} isn't the name of a content file")]
    ContentFileName(String),
    #[error("Can't open a file of type {0:?} as an image")]
    NotAnImage(String),
    #[error("{0}")]
    Fetch(String),
}

pub type Result<T> = std::result::Result<T, Error>;

pub struct Backend {
    pub library: Arc<SqliteFile>,
    pub cache: SqliteFile,
    pub snapshots: SnapshotFolder,
    pub content: ContentFolder,
    pub image_copies: ImageCopies,
    pub sites: SiteFetcher,
}

impl Backend {
    pub fn open(data_folder: &Path, temporary_folder: &Path) -> Result<Self> {
        fs::create_dir_all(data_folder)?;
        let library = Arc::new(SqliteFile::open(&data_folder.join("library.db"))?);
        Ok(Self {
            cache: SqliteFile::open(&data_folder.join("cache.db"))?,
            snapshots: SnapshotFolder::create(data_folder.join("snapshots"), Arc::clone(&library))?,
            content: ContentFolder::new(data_folder.join("content")),
            image_copies: ImageCopies::start_empty(temporary_folder.join("opened-images"))?,
            sites: SiteFetcher::new()?,
            library,
        })
    }
}
