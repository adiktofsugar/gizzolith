use std::sync::Mutex;

/// What other apps have shared, until the page takes it. The page may not have loaded yet when it arrives.
#[derive(Default)]
pub struct SharedUrls(Mutex<Vec<String>>);

impl SharedUrls {
    #[cfg(mobile)]
    pub fn add(&self, urls: Vec<tauri::Url>) {
        self.0.lock().unwrap().extend(urls.into_iter().map(String::from));
    }

    pub fn take(&self) -> Vec<String> {
        std::mem::take(&mut *self.0.lock().unwrap())
    }
}

#[cfg(mobile)]
pub fn receive(app: &tauri::AppHandle, urls: Vec<tauri::Url>) {
    use tauri::{Emitter, Manager};

    app.state::<SharedUrls>().add(urls);
    // It only fails while there's no page, and a page asks for these when it loads.
    let _ = app.emit("shared", ());
}
