// Cargo runs this in place of the program that `pnpm dev:windows` built, with the program's path as an argument.

import { execFileSync, spawn } from "node:child_process";
import path from "node:path";

const [program, ...programArguments] = process.argv.slice(2);
if (!program) throw new Error("Pass the path of a Windows program.");

const programFile = path.resolve(program);
const windowsPath = execFileSync("wslpath", ["-w", programFile], { encoding: "utf8" }).trim();

/** Matches the whole path because an installed copy has the same file name. */
function stopApp(): void {
  const quotedPath = `'${windowsPath.replaceAll("'", "''")}'`;
  const script = `
    $running = Get-Process | Where-Object Path -eq ${quotedPath}
    if ($running) { $running | Stop-Process -Force; $running | Wait-Process -Timeout 10 }
    exit 0
  `;
  execFileSync("powershell.exe", ["-NoProfile", "-Command", script], { stdio: ["ignore", "inherit", "inherit"] });
}

// Killing a Windows program's Linux process leaves the program running. Tauri does that before each restart, and the
// new copy would then quit because only one can be open.
stopApp();

const app = spawn(programFile, programArguments, { stdio: "inherit" });

for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
  process.once(signal, () => {
    stopApp();
    process.exit(1);
  });
}

app.once("error", (error) => {
  console.error(error);
  process.exit(1);
});
app.once("exit", (code) => process.exit(code ?? 1));
