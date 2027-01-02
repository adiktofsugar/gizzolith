# Packaging

| Command | Result, under `packages/app/src-tauri` |
|---|---|
| `pnpm package:windows` | `target/x86_64-pc-windows-msvc/release/bundle/nsis/` |
| `pnpm package:android` | `gen/android/app/build/outputs/apk/universal/release/` |
| `pnpm package:linux` | `target/release/bundle/appimage/` |

`package:linux` sets `NO_STRIP` because the `strip` that Tauri downloads is too old for Fedora's libraries.

## Releasing

`.github/workflows/release.yml` builds the Windows and Android apps, and puts them in a GitHub release. It needs the
secrets described in [Signing the Android app](#signing-the-android-app).

1. Run `pnpm bump:patch`, `pnpm bump:minor` or `pnpm bump:major`. It changes `version` in
   `packages/app/src-tauri/tauri.conf.json`, and commits that. Android's version code is made from it, so it always has to go up.
2. Push the commit, then run `pnpm release`. It tags the last commit with the version, and pushes the tag, which starts
   the workflow. If the tag is already here but not on GitHub, it only pushes it. If it's on GitHub, it fails.

To only try the build, run the workflow by hand with `gh workflow run release.yml`. The apps are then in the run's
artifacts.

The release notes are `.github/release-notes.md`, which says how to install each app, followed by GitHub's list of changes.

To add a platform, add a job that downloads the `frontend` artifact and uploads its app as `release-<platform>`. Then add
the job to what `release` needs, and its instructions to the release notes.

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

The release workflow gets the key from two secrets:

```sh
base64 -w0 ~/gizzolith.jks | gh secret set ANDROID_KEYSTORE_BASE64
gh secret set ANDROID_KEYSTORE_PASSWORD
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
