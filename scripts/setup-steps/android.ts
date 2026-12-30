import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { canRun, onWindows, read, run } from "./command.ts";
import type { Step } from "./step.ts";

const NDK_VERSION = "28.2.13676358";
const SYSTEM_IMAGE = "system-images;android-36;google_apis;x86_64";
const EMULATED_DEVICE = "gizzolith-tablet";

// From https://dl.google.com/android/repository/repository2-3.xml, which only has SHA-1 checksums.
const TOOLS_DOWNLOAD = onWindows
  ? { file: "commandlinetools-win-17093898_latest.zip", sha1: "967ec3b35648fec8bb5720e2745b04073767a1ce" }
  : { file: "commandlinetools-linux-17093898_latest.zip", sha1: "004febf4fc1c08a429c3a8bb9811ce5b48c69652" };

// Where Tauri looks when ANDROID_HOME isn't set.
const defaultSdkFolder = onWindows
  ? path.join(process.env.LOCALAPPDATA ?? os.homedir(), "Android/Sdk")
  : path.join(os.homedir(), "Android/Sdk");
const sdkFolder = process.env.ANDROID_HOME ?? defaultSdkFolder;

function sdkProgram(name: string): string {
  return path.join(sdkFolder, "cmdline-tools/latest/bin", onWindows ? `${name}.bat` : name);
}

function hasInSdk(...folders: string[]): boolean {
  return folders.every((folder) => fs.existsSync(path.join(sdkFolder, folder)));
}

async function downloadTools(): Promise<void> {
  const toolsFolder = path.join(sdkFolder, "cmdline-tools");
  fs.mkdirSync(toolsFolder, { recursive: true });
  // On the same disk, so that the last step can be a rename.
  const temporaryFolder = fs.mkdtempSync(path.join(toolsFolder, "download-"));
  try {
    const response = await fetch(`https://dl.google.com/android/repository/${TOOLS_DOWNLOAD.file}`);
    if (!response.ok) throw new Error(`Downloading the Android tools failed with HTTP ${response.status}`);
    const contents = Buffer.from(await response.arrayBuffer());
    const sha1 = createHash("sha1").update(contents).digest("hex");
    if (sha1 !== TOOLS_DOWNLOAD.sha1) throw new Error("The downloaded Android tools have the wrong checksum");

    const archive = path.join(temporaryFolder, "tools.zip");
    fs.writeFileSync(archive, contents);
    // The tar that comes with Windows can read zip files.
    if (onWindows) await run(["tar", "-xf", archive, "-C", temporaryFolder]);
    else await run(["unzip", "-q", archive, "-d", temporaryFolder]);
    fs.renameSync(path.join(temporaryFolder, "cmdline-tools"), path.join(toolsFolder, "latest"));
  } finally {
    fs.rmSync(temporaryFolder, { recursive: true, force: true });
  }
}

export const androidSteps: Step[] = [
  {
    title: "Rust for Android",
    reason: "Lets Rust compile for Android devices, and for the emulator.",
    needs: ["rustup"],
    isDone: () => {
      const targets = read("rustup", "target", "list", "--installed") ?? "";
      return ["aarch64-linux-android", "x86_64-linux-android"].every((target) => targets.includes(target));
    },
    commands: [["rustup", "target", "add", "aarch64-linux-android", "x86_64-linux-android"]],
  },
  {
    title: "Android command line tools",
    reason: `They install the rest of the Android SDK. They go in ${sdkFolder}. Set ANDROID_HOME to use another folder.`,
    isDone: () => fs.existsSync(sdkProgram("sdkmanager")),
    commands: [{ description: `Download and unpack ${TOOLS_DOWNLOAD.file}`, run: downloadTools }],
  },
  {
    title: "Android SDK",
    reason: "Compiles Rust's C libraries for Android, and installs apps on devices. It's over 2 GB, and asks you to accept Google's license.",
    needs: ["java"],
    isDone: () => hasInSdk("platform-tools", `ndk/${NDK_VERSION}`),
    // Gradle downloads the versions it wants of everything else.
    commands: [[sdkProgram("sdkmanager"), `--sdk_root=${sdkFolder}`, "platform-tools", `ndk;${NDK_VERSION}`]],
  },
  {
    title: "Android emulator",
    reason: `A tablet named ${EMULATED_DEVICE}, for \`pnpm test:e2e:android\`. It's several gigabytes, and a real device is enough for \`pnpm dev:android\`.`,
    needs: ["java"],
    isDone: () =>
      hasInSdk("emulator", SYSTEM_IMAGE.replaceAll(";", "/")) &&
      (read(sdkProgram("avdmanager"), "list", "avd", "--compact") ?? "").split(/\r?\n/).includes(EMULATED_DEVICE),
    commands: [
      [sdkProgram("sdkmanager"), `--sdk_root=${sdkFolder}`, "emulator", SYSTEM_IMAGE],
      [sdkProgram("avdmanager"), "create", "avd", "--name", EMULATED_DEVICE, "--package", SYSTEM_IMAGE, "--device", "pixel_tablet"],
    ],
  },
  {
    title: "adb in PATH",
    reason: `\`pnpm test:e2e:android\` runs it. Add ${path.join(sdkFolder, "platform-tools")} to your PATH.`,
    isDone: () => canRun("adb"),
    commands: [],
  },
];
