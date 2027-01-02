import { execFileSync } from "node:child_process";
import path from "node:path";
import semver from "semver";
import { APP_CONFIG, readAppVersion, writeAppVersion } from "./app-version.ts";

const PARTS = ["patch", "minor", "major"] as const;

const args = process.argv.slice(2);
const part = PARTS.find((name) => name === args[0]);
if (!part || args.length > 1) {
  console.error(`Usage: node scripts/bump-version.ts <${PARTS.join("|")}>`);
  process.exit(1);
}

process.chdir(path.join(import.meta.dirname, ".."));

// The commit takes the whole file, so other changes in it would be included.
const uncommittedChanges = execFileSync("git", ["status", "--porcelain", "--", APP_CONFIG], { encoding: "utf8" });
if (uncommittedChanges !== "") {
  console.error(`${APP_CONFIG} has uncommitted changes. Commit or undo them first.`);
  process.exit(1);
}

const currentVersion = readAppVersion();
const nextVersion = semver.inc(currentVersion, part);
if (!nextVersion) {
  console.error(`${APP_CONFIG} has an invalid version: ${currentVersion}`);
  process.exit(1);
}

writeAppVersion(nextVersion);
// With a path, Git leaves out anything else that's staged.
execFileSync("git", ["commit", "--message", `Bump the version to ${nextVersion}`, "--", APP_CONFIG], { stdio: "inherit" });
console.log(`${currentVersion} -> ${nextVersion}`);
