use std::path::{Path, PathBuf};

use serde::Serialize;
use tauri::{
    Manager,
    plugin::{Builder, PluginHandle, TauriPlugin},
};

/// Opens files on Android, where the opener plugin only opens web addresses. `FileViewerPlugin.kt` does the work.
pub struct FileViewer(PluginHandle<tauri::Wry>);

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FileToOpen<'a> {
    path: PathBuf,
    media_type: &'a str,
}

impl FileViewer {
    pub fn open(&self, path: &Path, media_type: &str) -> Result<(), String> {
        let file = FileToOpen { path: path.to_owned(), media_type };
        self.0.run_mobile_plugin::<()>("open", file).map_err(|error| error.to_string())
    }
}

pub fn init() -> TauriPlugin<tauri::Wry> {
    Builder::new("file-viewer")
        .setup(|app, api| {
            let handle = api.register_android_plugin("rocks.sackof.gizzolith", "FileViewerPlugin")?;
            app.manage(FileViewer(handle));
            Ok(())
        })
        .build()
}
