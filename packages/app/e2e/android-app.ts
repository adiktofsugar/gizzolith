import { execFileSync } from "node:child_process";
import path from "node:path";
import { _android, type AndroidDevice } from "@playwright/test";
import { FIXTURE_PORT } from "./fixture-sites.ts";

export const ANDROID_APP_ID = "rocks.sackof.gizzolith";

const APK = path.join(
  import.meta.dirname,
  "../src-tauri/gen/android/app/build/outputs/apk/universal/debug/app-universal-debug.apk",
);

/** Never a real device, since the tests erase the app's library. */
export async function findEmulator(): Promise<AndroidDevice> {
  const devices = await _android.devices();
  const emulator = devices.find((device) => device.serial().startsWith("emulator-"));
  if (!emulator) throw new Error("No Android emulator is running");
  return emulator;
}

export async function showAndroidApp(emulator: AndroidDevice): Promise<void> {
  await emulator.shell(`am start -n ${ANDROID_APP_ID}/.MainActivity`);
}

/** Shares text as another app would, starting this one if it isn't running. */
export async function shareWithAndroidApp(text: string): Promise<void> {
  const emulator = await findEmulator();
  const target = `-n ${ANDROID_APP_ID}/.MainActivity`;
  await emulator.shell(`am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT '${text}' ${target}`);
}

/** Starts it with an empty library. */
export async function startAndroidApp(): Promise<void> {
  const emulator = await findEmulator();
  const runAdb = (...options: string[]) => execFileSync("adb", ["-s", emulator.serial(), ...options]);
  // This deletes its library too, and it can't be updated from a build that was signed with another key.
  await emulator.shell(`pm uninstall ${ANDROID_APP_ID}`);
  runAdb("install", APK);
  // The test sites run on this computer.
  runAdb("reverse", `tcp:${FIXTURE_PORT}`, `tcp:${FIXTURE_PORT}`);
  await showAndroidApp(emulator);
}
