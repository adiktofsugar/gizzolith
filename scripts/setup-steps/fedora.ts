import { canRun, read } from "./command.ts";
import { hasJdk, JDK_REASON, SELECT_JDK } from "./jdk.ts";
import type { Step } from "./step.ts";

function installPackages(title: string, reason: string, packages: string[]): Step {
  return {
    title,
    reason,
    isDone: () => read("rpm", "-q", ...packages) !== null,
    commands: [["sudo", "dnf", "install", ...packages]],
  };
}

export const fedoraSteps: Step[] = [
  installPackages("Build tools", "Rust links with GCC. CMake builds the engine that reflows PDFs.", [
    "gcc-c++",
    "make",
    "cmake",
    "git",
    // For unpacking the Android tools.
    "unzip",
  ]),
  installPackages("Linux app libraries", "Tauri needs them to run the app here, with `pnpm dev`, and to package it for Linux.", [
    // Shows the app's pages.
    "webkit2gtk4.1-devel",
    // These two are for tray icons, which are part of every AppImage.
    "libappindicator-gtk3-devel",
    "librsvg2-devel",
    "libxdo-devel",
    // Makes the libraries in an AppImage find each other.
    "patchelf",
  ]),
  installPackages("Windows cross-compiling", "Builds the Windows app and its installer from here, which `pnpm test:e2e` also needs.", [
    // The compiler and linker that cargo-xwin uses. Clang also compiles SQLite.
    "clang",
    "lld",
    "llvm",
    // The installer is a 32-bit program that installs a 64-bit one. Its parts have to be from the same version as
    // `makensis`, or it reports success and does nothing, so the ones Tauri's guide says to download don't work.
    "mingw32-nsis",
    "mingw64-nsis",
  ]),
  {
    title: "Rust",
    reason: "Everything outside the app's pages is written in it.",
    isDone: () => canRun("rustup") && canRun("cargo"),
    commands: [
      ["sudo", "dnf", "install", "rustup"],
      ["rustup-init", "-y"],
    ],
  },
  {
    title: "Rust for Windows",
    reason: "Lets Rust compile for Windows from here. cargo-xwin downloads the Windows SDK, under Microsoft's license.",
    needs: ["rustup"],
    isDone: () => {
      const targets = read("rustup", "target", "list", "--installed") ?? "";
      return targets.includes("x86_64-pc-windows-msvc") && canRun("cargo-xwin");
    },
    commands: [
      ["rustup", "target", "add", "x86_64-pc-windows-msvc"],
      ["cargo", "install", "--locked", "cargo-xwin"],
    ],
  },
  {
    title: "Java development kit",
    reason: JDK_REASON,
    isDone: hasJdk,
    commands: [["sudo", "dnf", "install", "java-21-openjdk-devel"]],
    ifStillMissing: SELECT_JDK,
  },
];
