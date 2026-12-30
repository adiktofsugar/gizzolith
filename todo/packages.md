# Packages

`desktop` means too many things: it's the Tauri app, for Android too, and it also holds the whole user interface. It should be a thin layer that connects the other packages to Tauri.

- Move the user interface to a package of its own: `ui`, `display`, `prioritizing`, `storage` and `content`. It would depend on `core`, and know nothing about Tauri.
- What's left is `main.tsx`, `platform`, `src-tauri` and the end-to-end tests. It fills the container with Tauri's versions of what the others need.
- `LinkOpener` and `FileSaver` are used by the user interface, so it would need its own abstract versions, as `core` has for `Database` and `HttpFetcher`.
- Decide whether the Rust `backend` crate should move out too. It doesn't depend on Tauri.
- Rename `desktop` to something that covers tablets, like `app`.
