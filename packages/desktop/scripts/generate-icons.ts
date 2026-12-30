import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import pngToIco from "png-to-ico";
import sharp from "sharp";

const desktopFolder = path.join(import.meta.dirname, "..");
const tauriFolder = path.join(desktopFolder, "src-tauri");
const iconsFolder = path.join(tauriFolder, "icons");
const androidResources = path.join(tauriFolder, "gen/android/app/src/main/res");

const detailedLogo = path.join(tauriFolder, "icon.png");
// Fine lines turn to noise at small sizes.
const simpleLogo = path.join(tauriFolder, "icon-small.png");
const LARGEST_SIMPLE_SIZE = 64;

// The same as the logo's ring, so that the ring blends into it.
const ANDROID_BACKGROUND = "#00101d";
const ANDROID_CANVAS = 1024;
// Launchers can crop anything outside the middle 66 of 108 units.
const ANDROID_SAFE_SIZE = Math.round((ANDROID_CANVAS * 66) / 108);

const WINDOWS_SIZES = [16, 24, 32, 48, 64, 256];
const TAURI_ICONS = ["128x128.png", "128x128@2x.png", "icon.icns", "icon.png"];

function resizedLogo(size: number): Promise<Buffer> {
  const logo = size <= LARGEST_SIMPLE_SIZE ? simpleLogo : detailedLogo;
  return sharp(logo).resize(size, size).png().toBuffer();
}

async function writeAndroidForeground(file: string): Promise<void> {
  const margin = (ANDROID_CANVAS - ANDROID_SAFE_SIZE) / 2;
  const transparent = { r: 0, g: 0, b: 0, alpha: 0 };
  await sharp(detailedLogo)
    .resize(ANDROID_SAFE_SIZE, ANDROID_SAFE_SIZE)
    .extend({
      top: Math.floor(margin),
      bottom: Math.ceil(margin),
      left: Math.floor(margin),
      right: Math.ceil(margin),
      background: transparent,
    })
    .png()
    .toFile(file);
}

async function runTauriGenerator(workFolder: string): Promise<string> {
  const foreground = path.join(workFolder, "android-foreground.png");
  await writeAndroidForeground(foreground);
  await fs.copyFile(detailedLogo, path.join(workFolder, "icon.png"));

  const manifest = {
    default: "icon.png",
    bg_color: ANDROID_BACKGROUND,
    android_fg: path.basename(foreground),
  };
  const manifestFile = path.join(workFolder, "manifest.json");
  await fs.writeFile(manifestFile, JSON.stringify(manifest));

  const outputFolder = path.join(workFolder, "output");
  const tauriCli = path.join(desktopFolder, "../../node_modules/@tauri-apps/cli/tauri.js");
  const generatorArguments = [tauriCli, "icon", manifestFile, "--output", outputFolder];
  // Its log is long, and "pipe" still includes it in the error if this fails.
  execFileSync(process.execPath, generatorArguments, { cwd: desktopFolder, stdio: "pipe" });
  return outputFolder;
}

// Tauri also makes iOS and Microsoft Store icons, so its output goes elsewhere first.
const workFolder = await fs.mkdtemp(path.join(os.tmpdir(), "gizzolith-icons-"));
try {
  const generated = await runTauriGenerator(workFolder);
  await fs.mkdir(iconsFolder, { recursive: true });
  for (const name of TAURI_ICONS) {
    await fs.copyFile(path.join(generated, name), path.join(iconsFolder, name));
  }
  await fs.cp(path.join(generated, "android"), androidResources, { recursive: true });

  const linuxIcon = await resizedLogo(32);
  await fs.writeFile(path.join(iconsFolder, "32x32.png"), linuxIcon);

  const windowsLayers = await Promise.all(WINDOWS_SIZES.map(resizedLogo));
  const windowsIcon = await pngToIco(windowsLayers);
  await fs.writeFile(path.join(iconsFolder, "icon.ico"), windowsIcon);
} finally {
  await fs.rm(workFolder, { recursive: true, force: true });
}
