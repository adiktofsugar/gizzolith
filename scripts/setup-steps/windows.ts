import fs from "node:fs";
import path from "node:path";
import { canRun, read } from "./command.ts";
import { hasJdk, JDK_REASON, SELECT_JDK } from "./jdk.ts";
import type { Step } from "./step.ts";

function install(id: string, ...options: string[]): Step["commands"] {
  return [["winget", "install", "--exact", "--id", id, ...options]];
}

function hasVisualCpp(): boolean {
  const programs = process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)";
  const vswhere = path.join(programs, "Microsoft Visual Studio/Installer/vswhere.exe");
  if (!fs.existsSync(vswhere)) return false;
  const compiler = "Microsoft.VisualStudio.Component.VC.Tools.x86.x64";
  const found = read(vswhere, "-products", "*", "-requires", compiler, "-property", "installationPath");
  return Boolean(found?.trim());
}

export const windowsSteps: Step[] = [
  {
    title: "Git",
    reason: "Gets the code that ours is built from.",
    isDone: () => canRun("git"),
    commands: install("Git.Git"),
  },
  {
    title: "Python",
    reason: "Emscripten, which compiles the engine that reflows PDFs, is written in it.",
    isDone: () => canRun("python"),
    commands: install("Python.Python.3.13"),
  },
  {
    title: "CMake and Ninja",
    reason: "They build the engine that reflows PDFs.",
    isDone: () => canRun("cmake") && canRun("ninja"),
    commands: [...install("Kitware.CMake"), ...install("Ninja-build.Ninja")],
  },
  {
    title: "Visual C++ build tools",
    reason: "Rust links with them. This is several gigabytes.",
    isDone: hasVisualCpp,
    commands: install(
      "Microsoft.VisualStudio.2022.BuildTools",
      "--override",
      "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended",
    ),
  },
  {
    title: "Rust",
    reason: "Everything outside the app's pages is written in it.",
    isDone: () => canRun("rustup") && canRun("cargo"),
    commands: install("Rustlang.Rustup"),
  },
  {
    title: "Java development kit",
    reason: JDK_REASON,
    isDone: hasJdk,
    commands: install("EclipseAdoptium.Temurin.21.JDK"),
    ifStillMissing: SELECT_JDK,
  },
];
