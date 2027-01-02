import { execFileSync } from "node:child_process";
import path from "node:path";
import { APP_CONFIG, parseAppVersion, readAppVersion } from "./app-version.ts";

const REMOTE = "origin";

/** Throws if Git fails, so that an unreachable remote isn't mistaken for a missing tag. */
function readGit(...args: string[]): string {
  return execFileSync("git", args, { encoding: "utf8", stdio: ["inherit", "pipe", "inherit"] });
}

function runGit(...args: string[]): void {
  execFileSync("git", args, { stdio: "inherit" });
}

function release(): void {
  const version = readAppVersion();
  const tag = `v${version}`;
  const tagRef = `refs/tags/${tag}`;

  const remoteTag = readGit("ls-remote", REMOTE, tagRef);
  if (remoteTag !== "") {
    throw new Error(`${tag} is already on ${REMOTE}. Run pnpm bump:patch, bump:minor or bump:major first.`);
  }

  const localTag = readGit("tag", "--list", tag);
  if (localTag === "") {
    // The tag is for the last commit, which may not have the version that's in the folder.
    const committedConfig = readGit("show", `HEAD:${APP_CONFIG}`);
    const committedVersion = parseAppVersion(committedConfig);
    if (committedVersion !== version) {
      throw new Error(`The last commit has version ${committedVersion}, not ${version}. Commit ${APP_CONFIG} first.`);
    }
    runGit("tag", tag);
    console.log(`Created ${tag}`);
  } else {
    console.log(`${tag} already exists here, but not on ${REMOTE}`);
  }

  runGit("push", REMOTE, tagRef);
}

process.chdir(path.join(import.meta.dirname, ".."));
try {
  release();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
