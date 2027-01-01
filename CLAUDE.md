# Running the app

`pnpm dev` doesn't exit until the app's window is closed, so never wait for it to finish. Run it as a background task,
and use separate commands for everything else.

First check that it isn't already running, including as `pnpm dev:windows` or `pnpm dev:android`. They all use port 5180,
so only one can run at a time. If this prints anything, it's probably the user's: use it or ask, but don't stop it. Don't
run `pnpm clean` then either, because it deletes files the running app needs.

```sh
ss -ltnpH 'sport = :5180'
```

**Start** it as a background task. The runner gives it a temporary library, because it would otherwise open the user's
real one. Don't set `XDG_DATA_HOME` for `pnpm dev` itself, since pnpm would also move its package store.

```sh
CARGO_TARGET_X86_64_UNKNOWN_LINUX_GNU_RUNNER='env XDG_DATA_HOME=/tmp/gizzolith-data' pnpm dev > /tmp/gizzolith-dev.log 2>&1
```

**Wait** for the process, with a limit. Don't search the log for Cargo's `Running` line: it has color codes in the middle.
It takes seconds, or a few minutes after `pnpm clean`. If this times out, read the log.

```sh
timeout 100 sh -c 'until pgrep -f "^target/debug/gizzolith"; do sleep 1; done'
```

**Stop** it by ending the app. Vite and `pnpm dev` then exit by themselves.

```sh
pkill -f '^target/debug/gizzolith'
```
