mod commands;
#[cfg(mobile)]
mod file_viewer;
mod open_file;
mod shared_urls;

use std::{error::Error, sync::Arc};

use backend::Backend;
use tauri::{App, Manager};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // During development on Android, Tauri fetches the page with its own client before `setup` runs.
    backend::install_tls_provider();

    let builder = tauri::Builder::default();

    // It has to be the first plugin, so that a second copy stops before it opens the library.
    #[cfg(desktop)]
    let builder = builder.plugin(tauri_plugin_single_instance::init(|app, _arguments, _folder| {
        if let Some(window) = app.get_webview_window("main") {
            let _ = window.unminimize();
            let _ = window.set_focus();
        }
    }));
    #[cfg(mobile)]
    let builder = builder.plugin(file_viewer::init());

    let app = builder
        // A link that started the app can arrive before `setup` has run.
        .manage(shared_urls::SharedUrls::default())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_os::init())
        .setup(|app| {
            let backend = open_backend(app)?;
            app.manage(Arc::new(backend));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::query_database,
            commands::batch_database,
            commands::read_content,
            commands::write_content,
            commands::delete_content,
            commands::take_daily_snapshot,
            commands::take_snapshot_before_migration,
            commands::fetch_site,
            commands::open_image,
            commands::take_shared_urls,
        ])
        .build(tauri::generate_context!())
        .expect("the app should start");

    app.run(|_app, _event| {
        #[cfg(mobile)]
        if let tauri::RunEvent::Opened { urls } = _event {
            shared_urls::receive(_app, urls);
        }
    });
}

fn open_backend(app: &App) -> Result<Backend, Box<dyn Error>> {
    let data_folder = app.path().app_data_dir()?;
    let cache_folder = app.path().app_cache_dir()?;
    Ok(Backend::open(&data_folder, &cache_folder)?)
}
