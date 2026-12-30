import fs from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import minimist from "minimist";
import { canRun, formatCommand, onWindows, run } from "./setup-steps/command.ts";
import { fedoraSteps } from "./setup-steps/fedora.ts";
import { sharedSteps } from "./setup-steps/shared.ts";
import type { Step } from "./setup-steps/step.ts";
import { windowsSteps } from "./setup-steps/windows.ts";

const HELP = `Usage: ./scripts/setup [--help]

Installs what's needed to develop, test and package the app, on Fedora or Windows.

It skips what's already there. For everything else, it says why it's needed, shows
the commands, and asks before running them. It can be run again at any time.

Options:
  -h, --help  Show this

Environment:
  ANDROID_HOME  Where the Android SDK is, or should go
  EMSDK         Where Emscripten is, or should go. The default is ~/emsdk
  JAVA_HOME     The Java to build Android apps with, instead of the one in PATH`;

function readOptions(): { help: boolean } {
  const unknown: string[] = [];
  const { help } = minimist<{ help: boolean }>(process.argv.slice(2), {
    boolean: ["help"],
    alias: { help: "h" },
    unknown: (argument) => {
      unknown.push(argument);
      return false;
    },
  });
  if (unknown.length > 0) {
    console.error(`Unknown: ${unknown.join(" ")}\n\n${HELP}`);
    process.exit(1);
  }
  return { help };
}

function isFedora(): boolean {
  const releaseFile = "/etc/os-release";
  if (!fs.existsSync(releaseFile)) return false;
  return /^ID="?fedora"?$/m.test(fs.readFileSync(releaseFile, "utf8"));
}

function stepsForThisSystem(): Step[] {
  if (onWindows) return [...windowsSteps, ...sharedSteps];
  if (isFedora()) return [...fedoraSteps, ...sharedSteps];
  throw new Error("This only knows how to set up Fedora and Windows. scripts/setup-steps/fedora.ts says what's needed.");
}

if (readOptions().help) {
  console.log(HELP);
  process.exit();
}

const prompt = createInterface({ input: process.stdin, output: process.stdout });
// Ctrl+C or the end of the input would otherwise look like success.
prompt.once("close", () => process.exit(1));

/** Returns whether the step's requirements are there now. */
async function offer(step: Step): Promise<boolean> {
  if (step.isDone()) {
    console.log(`[ok] ${step.title}`);
    return true;
  }
  console.log(`\n${step.title}\n  ${step.reason}`);
  const missing = step.needs?.filter((program) => !canRun(program)) ?? [];
  if (missing.length > 0) {
    console.log(`  Skipped, because it needs ${missing.join(" and ")}. If that was just installed, use a new terminal.`);
    return false;
  }
  if (step.commands.length === 0) return false;
  for (const command of step.commands) console.log(`    ${formatCommand(command)}`);
  const answer = await prompt.question("  Run this? [y/N] ");
  if (!/^y(es)?$/i.test(answer.trim())) return false;

  // The commands ask questions of their own, such as for a password.
  prompt.pause();
  for (const command of step.commands) await run(command);
  prompt.resume();
  if (step.isDone()) return true;
  console.log(`  ${step.ifStillMissing ?? "It isn't found yet. Use a new terminal, and run this again."}`);
  return false;
}

// Git's commands are about the repository, wherever this is run from.
process.chdir(path.join(import.meta.dirname, ".."));
const remaining: string[] = [];
for (const step of stepsForThisSystem()) {
  const isDone = await offer(step);
  if (!isDone) remaining.push(step.title);
}
console.log(remaining.length === 0 ? "\nEverything is set up." : `\nStill missing: ${remaining.join(", ")}`);
process.exit();
