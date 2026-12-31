import { execFileSync, spawn } from "node:child_process";
import path from "node:path";

// These have to match `src-tauri/tauri.e2e.conf.json`, which keeps this app apart from an installed one.
const APP_ID = "rocks.sackof.gizzolith.e2e";
const PROGRAM = "gizzolith-e2e";
export const WINDOWS_DEBUGGING_PORT = 9333;

const PROGRAM_FILE = path.join(
  import.meta.dirname,
  `../src-tauri/target/x86_64-pc-windows-msvc/debug/${PROGRAM}.exe`,
);

function runPowerShell(script: string): void {
  // Without the exit, an error that the script ignored would still count as a failure.
  const strictScript = `$ErrorActionPreference = 'Stop'; ${script}; exit 0`;
  execFileSync("powershell.exe", ["-NoProfile", "-Command", strictScript], { stdio: "inherit" });
}

export function stopWindowsApp(): void {
  runPowerShell(`Get-Process ${PROGRAM} -ErrorAction SilentlyContinue | Stop-Process -Force`);
}

/** Starts it with an empty library. */
export function startWindowsApp(): void {
  // The webview's processes hold on to their files for a moment after the app is gone.
  runPowerShell(`
    $running = Get-Process ${PROGRAM} -ErrorAction SilentlyContinue
    if ($running) { $running | Stop-Process -Force; Start-Sleep 2 }
    foreach ($parent in $env:APPDATA, $env:LOCALAPPDATA) {
      $folder = Join-Path $parent '${APP_ID}'
      if (Test-Path $folder) { Remove-Item -Recurse -Force $folder }
    }
  `);
  const app = spawn(PROGRAM_FILE, { detached: true, stdio: "ignore" });
  app.unref();
}
