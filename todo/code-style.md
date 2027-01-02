# Code style TODOs

- unit tests should use real classes, not `{ whatever } as unknown as Thing`. It should just be `new Thing({ ... })` and the `Thing` class can take in something else that's mocked, etc etc.
- use tanstack router for type safety (unless we can't get around running an extra process)

## Packages

`app` is the Tauri app, and it also holds the whole user interface. It should be a thin layer that connects the other packages to Tauri.

- Move the user interface to a package of its own: `ui`, `display`, `prioritizing`, `storage` and `content`. It would depend on `core`, and know nothing about Tauri.
- What's left is `main.tsx`, `platform`, `src-tauri` and the end-to-end tests. It fills the container with Tauri's versions of what the others need.
- `LinkOpener` and `FileSaver` are used by the user interface, so it would need its own abstract versions, as `core` has for `Database` and `HttpFetcher`.
- Decide whether the Rust `backend` crate should move out too. It doesn't depend on Tauri.
