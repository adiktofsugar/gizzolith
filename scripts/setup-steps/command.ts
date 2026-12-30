import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

export const onWindows = process.platform === "win32";

/** A program and its arguments, or something to do that has no program. */
export type Command = [program: string, ...args: string[]] | { description: string; run: () => Promise<void> };

// Rust's programs are here as soon as they're installed, but only new terminals look for them.
const cargoPrograms = path.join(os.homedir(), ".cargo/bin");
process.env.PATH = `${process.env.PATH}${path.delimiter}${cargoPrograms}`;

function quote(text: string): string {
  return /^[\w./:=@+\\-]+$/.test(text) ? text : `"${text}"`;
}

export function formatCommand(command: Command): string {
  return Array.isArray(command) ? command.map(quote).join(" ") : command.description;
}

function spawn(program: string, args: string[], stdio: "inherit" | "pipe") {
  // Many of these are batch files on Windows, which only its shell can run.
  if (onWindows) return spawnSync([program, ...args].map(quote).join(" "), { shell: true, stdio, encoding: "utf8" });
  return spawnSync(program, args, { stdio, encoding: "utf8" });
}

export async function run(command: Command): Promise<void> {
  if (!Array.isArray(command)) return command.run();
  const [program, ...args] = command;
  const { status, error } = spawn(program, args, "inherit");
  if (error) throw error;
  if (status !== 0) throw new Error(`Failed with exit code ${status}: ${formatCommand(command)}`);
}

/** What a command prints, or null if it fails or doesn't exist. */
export function read(program: string, ...args: string[]): string | null {
  const { status, stdout, stderr } = spawn(program, args, "pipe");
  return status === 0 ? stdout + stderr : null;
}

export function canRun(program: string): boolean {
  return read(program, "--version") !== null;
}
