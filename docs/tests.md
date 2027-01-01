# Tests

## Unit tests

`pnpm test` runs every package's tests with Vitest, and the Rust backend's with Cargo. Wireit skips a package if nothing
it depends on has changed since its tests last passed.

- Tests are in a `__test__` folder beside the code. What they share is in the package's `test-support` folder.
- Core's tests use fakes for what the app provides, such as `FakeHttp`, but a real SQLite database in memory.
- The app's component tests run in jsdom. `MockServiceProvider` supplies only the services that a test lists, and fails
  if a component asks for another.

## End-to-end tests

Playwright controls the real app through its webview, and `e2e/fixture-sites.ts` serves the feeds it reads. There are
none for Linux, because Playwright can't control its webview.

The tests share one app and one library, so they run one at a time and their order matters. `playwright.config.ts` says
which files have to be first.

Don't wait for a fixed time. Expect what should appear, or call `waitUntilStill` when nothing in particular does. It
waits for scrolling and transitions to end, and for every `data-loading` attribute to go away, so give that attribute to
anything else that tests have to wait for.

### Windows

`pnpm test:e2e` builds the app, then starts and tests it from WSL. It has its own identifier, so it doesn't touch an
installed copy or its library.

- **The window is hidden.** Windows can't put it off the screen instead, because Tauri ignores positions that aren't on
  a monitor. The browser arguments in `tauri.e2e.conf.json` keep the page running at full speed while it's out of sight.
- **Links and images don't open.** Playwright answers those calls before they reach Rust, so the tests only check what
  the app asked to open.
- **Screenshots are off.** Each one takes over a second through WSL. Set `E2E_SCREENSHOTS=1` to save them in
  `packages/app/test-results`.
- **A tunnel connects WSL to the webview's debugging port.** It listens on a different port than the app. WSL also
  listens on Windows to any port that's open here, so with the same one, the tunnel could take the app's port and
  connect to itself.

If the app doesn't start, the other tests are skipped.

After turning the mouse wheel, call `waitUntilStill` before doing something else that scrolls. The webview smooths the wheel's movement
out, and what's left of it is added to the new position.

### Android

`pnpm test:e2e:android` needs an emulator that's already running. It **erases the app's library** there, and refuses to
use a real device.

It opens real links and images on the emulator, because calls to Rust aren't requests on Android and Playwright can't
answer them.
