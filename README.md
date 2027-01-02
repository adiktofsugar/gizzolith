# Gizzolith

<img src="packages/app/src-tauri/icon.png" alt="A pigeon swallowing an RSS icon" width="160" />

A feed reader for Windows, Android and Linux, made with [Tauri](https://v2.tauri.app). It saves posts for reading offline,
and reflows PDFs to fit the screen.

## Setup

With Node 24 or newer, run:

```sh
./scripts/setup
```

It works on Fedora and Windows, and asks before it installs anything outside this folder. Nobody has set up a Windows
computer with it yet, and some of the build scripts only run on Linux.

Android builds use your current Java. They've only been verified with Java 21.

## Development

| Command | |
|---|---|
| `pnpm dev` | Runs the app here, and reloads it when the code changes |
| `pnpm dev:windows` | The same, as a Windows app started from WSL |
| `pnpm dev:android` | The same, on a connected device or an emulator |
| `pnpm build` | Builds the app for this system, without an installer, as `packages/app/src-tauri/target/release/gizzolith` |
| `pnpm clean` | Deletes what's been built, but not `node_modules`. Use it after moving the folder, since some builds remember where they were |
| `pnpm bump:patch` | Raises the app's version and commits it, as do `pnpm bump:minor` and `pnpm bump:major` |
| `pnpm release` | [Releases](docs/packaging.md#releasing) the app's current version |
| `pnpm update:small-web` | Updates the app's copy of [Kagi's Small Web list](docs/small-web.md) |
| `pnpm check` | Checks types and GitHub workflows |
| `pnpm test` | Runs the unit tests, including Rust's |
| `pnpm test:e2e` | Builds the app for Windows, then starts and tests it from WSL |
| `pnpm test:e2e:android` | Does the same on an emulator that's already running |

The commands that start with `tauri` in `packages/app/package.json` take Tauri's options at the end, such as
`pnpm dev:android --open`.

- Don't start the emulator with `-no-boot-anim`. `pnpm dev:android` waits for that animation to end before it starts the
  app.
- `pnpm dev:android` passes `--host 127.0.0.1` so that a device loads the page through adb. Otherwise Tauri uses this
  computer's network address, which a phone can't reach when that's WSL's.

[docs/packages.md](docs/packages.md) explains what each package is for.

[docs/tests.md](docs/tests.md) explains how the unit and end-to-end tests work.

[docs/packaging.md](docs/packaging.md) is about making installers, and where the app keeps its data.
