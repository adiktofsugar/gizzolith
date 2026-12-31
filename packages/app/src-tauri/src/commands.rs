//! What the page can ask for. `src/platform/TauriCommands.ts` calls these.

use std::sync::Arc;

use backend::{Backend, ContentKey, SiteRequest, SqlRow, SqlStatement, SqliteFile, frame};
use base64::{Engine, prelude::BASE64_STANDARD};
use chrono::Utc;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State, async_runtime::spawn_blocking, ipc::Response};

use crate::{open_file::open_file, shared_urls::SharedUrls};

#[derive(Debug, thiserror::Error)]
pub enum CommandError {
    #[error(transparent)]
    Backend(#[from] backend::Error),
    #[error(transparent)]
    Base64(#[from] base64::DecodeError),
    #[error("Couldn't open the image: {0}")]
    OpenFile(String),
    #[error(transparent)]
    Tauri(#[from] tauri::Error),
}

impl Serialize for CommandError {
    fn serialize<S: serde::Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_str(self)
    }
}

type CommandResult<T> = Result<T, CommandError>;
type SharedBackend<'a> = State<'a, Arc<Backend>>;

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum DatabaseName {
    Library,
    Cache,
}

impl DatabaseName {
    fn select(self, backend: &Backend) -> &SqliteFile {
        match self {
            Self::Library => &backend.library,
            Self::Cache => &backend.cache,
        }
    }
}

/// Keeps slow disk work away from the threads that answer other commands.
async fn with_backend<T: Send + 'static>(
    backend: SharedBackend<'_>,
    work: impl FnOnce(&Backend) -> CommandResult<T> + Send + 'static,
) -> CommandResult<T> {
    let backend = Arc::clone(&backend);
    spawn_blocking(move || work(&backend)).await?
}

#[tauri::command]
pub async fn query_database(
    backend: SharedBackend<'_>,
    database: DatabaseName,
    statement: SqlStatement,
) -> CommandResult<Vec<SqlRow>> {
    with_backend(backend, move |backend| Ok(database.select(backend).query(&statement)?)).await
}

#[tauri::command]
pub async fn batch_database(
    backend: SharedBackend<'_>,
    database: DatabaseName,
    statements: Vec<SqlStatement>,
) -> CommandResult<Vec<Vec<SqlRow>>> {
    with_backend(backend, move |backend| Ok(database.select(backend).batch(&statements)?)).await
}

/// Answers with whether the file exists, framed with its contents.
#[tauri::command]
pub async fn read_content(backend: SharedBackend<'_>, key: ContentKey, name: String) -> CommandResult<Response> {
    with_backend(backend, move |backend| {
        let contents = backend.content.read(&key, &name)?;
        let exists = contents.is_some();
        Ok(Response::new(frame(&exists, &contents.unwrap_or_default())?))
    })
    .await
}

#[tauri::command]
pub async fn write_content(
    backend: SharedBackend<'_>,
    key: ContentKey,
    name: String,
    contents: String,
) -> CommandResult<()> {
    with_backend(backend, move |backend| {
        let contents = BASE64_STANDARD.decode(contents)?;
        Ok(backend.content.write(&key, &name, &contents)?)
    })
    .await
}

#[tauri::command]
pub async fn delete_content(backend: SharedBackend<'_>, key: ContentKey, name: String) -> CommandResult<()> {
    with_backend(backend, move |backend| Ok(backend.content.delete(&key, &name)?)).await
}

#[tauri::command]
pub async fn take_daily_snapshot(backend: SharedBackend<'_>) -> CommandResult<()> {
    with_backend(backend, |backend| Ok(backend.snapshots.take_daily(Utc::now())?)).await
}

#[tauri::command]
pub async fn take_snapshot_before_migration(backend: SharedBackend<'_>, from_version: u32) -> CommandResult<()> {
    with_backend(backend, move |backend| Ok(backend.snapshots.take_before_migration(from_version, Utc::now())?)).await
}

/// Answers with the site's status and headers, framed with its body.
#[tauri::command]
pub async fn fetch_site(backend: SharedBackend<'_>, request: SiteRequest) -> CommandResult<Response> {
    let site = backend.sites.fetch(request).await?;
    Ok(Response::new(frame(&site.details, &site.body)?))
}

#[tauri::command]
pub async fn open_image(
    app: AppHandle,
    backend: SharedBackend<'_>,
    media_type: String,
    contents: String,
) -> CommandResult<()> {
    with_backend(backend, move |backend| {
        let contents = BASE64_STANDARD.decode(contents)?;
        let copy = backend.image_copies.save(&media_type, &contents)?;
        open_file(&app, &copy, &media_type).map_err(CommandError::OpenFile)
    })
    .await
}

#[tauri::command]
pub fn take_shared_urls(shared: State<'_, SharedUrls>) -> Vec<String> {
    shared.take()
}
