use std::{
    fs,
    path::{Path, PathBuf},
    sync::Arc,
};

use chrono::{DateTime, NaiveDate, Utc};

use crate::{Result, SqliteFile};

const DAILY_SNAPSHOTS_KEPT: usize = 7;

pub struct SnapshotFolder {
    folder: PathBuf,
    library: Arc<SqliteFile>,
}

impl SnapshotFolder {
    pub fn create(folder: PathBuf, library: Arc<SqliteFile>) -> Result<Self> {
        fs::create_dir_all(&folder)?;
        Ok(Self { folder, library })
    }

    pub fn take_daily(&self, now: DateTime<Utc>) -> Result<()> {
        let day = now.format("%Y-%m-%d");
        self.take(&format!("library-{day}.db"))?;
        self.prune_daily()
    }

    pub fn take_before_migration(&self, from_version: u32, now: DateTime<Utc>) -> Result<()> {
        let timestamp = now.format("%Y-%m-%dT%H-%M-%S-%3fZ");
        let next_version = from_version + 1;
        self.take(&format!("library-before-v{next_version}-{timestamp}.db"))
    }

    fn take(&self, name: &str) -> Result<()> {
        let path = self.folder.join(name);
        if path.exists() {
            return Ok(());
        }

        // Writing under another name first means a crash can't leave a partial file that looks complete.
        let partial_path = self.folder.join(format!("{name}.partial"));
        remove_if_present(&partial_path)?;
        self.library.copy_to(&partial_path)?;
        fs::rename(partial_path, path)?;
        Ok(())
    }

    fn prune_daily(&self) -> Result<()> {
        let mut dated = Vec::new();
        for entry in fs::read_dir(&self.folder)? {
            let entry = entry?;
            let day = entry.file_name().to_str().and_then(daily_snapshot_day);
            if let Some(day) = day {
                dated.push((day, entry.path()));
            }
        }
        dated.sort();
        let newest_first = dated.into_iter().rev();
        for (_, expired) in newest_first.skip(DAILY_SNAPSHOTS_KEPT) {
            fs::remove_file(expired)?;
        }
        Ok(())
    }
}

fn daily_snapshot_day(name: &str) -> Option<NaiveDate> {
    let day = name.strip_prefix("library-")?.strip_suffix(".db")?;
    day.parse().ok()
}

fn remove_if_present(path: &Path) -> Result<()> {
    if path.exists() {
        fs::remove_file(path)?;
    }
    Ok(())
}
