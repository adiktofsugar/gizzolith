# Packaging

| Command | Result, under `packages/app/src-tauri` |
|---|---|
| `pnpm package:windows` | `target/x86_64-pc-windows-msvc/release/bundle/nsis/` |
| `pnpm package:android` | `gen/android/app/build/outputs/apk/universal/release/` |
| `pnpm package:linux` | `target/release/bundle/appimage/` |

`package:linux` sets `NO_STRIP` because the `strip` that Tauri downloads is too old for Fedora's libraries.

## Icons

They're made from two images in `packages/app/src-tauri`: `icon.png`, and `icon-small.png` for desktop sizes up to
64px. Builds and `pnpm dev` remake them when either image changes. To do only that, run `pnpm icons` in
`packages/app`. Commit the results.

## Signing the Android app

Android only installs signed apps, and only updates an app with one signed by the same key. **Back up the key.** Without
it, the app has to be uninstalled before a new version can be installed, which deletes the library.

Create it once:

```sh
keytool -genkey -v -keystore ~/gizzolith.jks -keyalg RSA -keysize 2048 -validity 10000 -alias gizzolith
```

Then describe it in `packages/app/src-tauri/gen/android/keystore.properties`, which Git ignores:

```properties
storeFile=/home/you/gizzolith.jks
password=...
keyAlias=gizzolith
```

The Windows app isn't signed, so SmartScreen warns about the installer.

## Where data is

Each installation has its own library. Feeds can be moved between them by exporting and importing OPML.

- Windows: `%APPDATA%\rocks.sackof.gizzolith`
- Linux: `~/.local/share/rocks.sackof.gizzolith`
- Android: the app's private storage. Clearing the app's storage or uninstalling it deletes the library.

`pnpm dev` uses the same library as an installed Linux app, and `pnpm dev:windows` the same as an installed Windows app.
Close the installed app first, because only one copy can be open. If the code has a new migration, the installed app
can't open the library again until it's updated.
