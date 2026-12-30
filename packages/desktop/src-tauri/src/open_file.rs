use std::path::Path;

use tauri::AppHandle;

/// Opens a file in the system's default app for its type.
#[cfg(desktop)]
pub fn open_file(app: &AppHandle, path: &Path, _media_type: &str) -> Result<(), String> {
    use tauri_plugin_opener::OpenerExt;

    app.opener().open_path(path.to_string_lossy(), None::<&str>).map_err(|error| error.to_string())
}

#[cfg(mobile)]
pub fn open_file(app: &AppHandle, path: &Path, media_type: &str) -> Result<(), String> {
    use tauri::Manager;

    app.state::<crate::file_viewer::FileViewer>().open(path, media_type)
}
