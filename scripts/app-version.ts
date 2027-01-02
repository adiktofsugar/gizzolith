import fs from "node:fs";
import path from "node:path";

/** Relative to the repository, with forward slashes, because Git needs it that way. */
export const APP_CONFIG = "packages/app/src-tauri/tauri.conf.json";

const configFile = path.join(import.meta.dirname, "..", APP_CONFIG);

export function parseAppVersion(configText: string): string {
  const config: { version: string } = JSON.parse(configText);
  return config.version;
}

export function readAppVersion(): string {
  const configText = fs.readFileSync(configFile, "utf8");
  return parseAppVersion(configText);
}

export function writeAppVersion(version: string): void {
  const configText = fs.readFileSync(configFile, "utf8");
  const config = JSON.parse(configText);
  const newConfig = { ...config, version };
  const newConfigText = JSON.stringify(newConfig, null, 2);
  fs.writeFileSync(configFile, `${newConfigText}\n`);
}
