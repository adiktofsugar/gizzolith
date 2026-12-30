import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { androidSteps } from "./android.ts";
import { canRun, onWindows } from "./command.ts";
import type { Step } from "./step.ts";

const EMSCRIPTEN_VERSION = "7.0.5";
// `packages/reader-engine/build.sh` looks in the same places.
const emsdkFolder = process.env.EMSDK ?? path.join(os.homedir(), "emsdk");
const emsdk = path.join(emsdkFolder, onWindows ? "emsdk.bat" : "emsdk");
const documentWorker = "packages/pdf-references/vendor/document-worker";

/** For every system, after the steps for the current one. */
export const sharedSteps: Step[] = [
  {
    title: "Zotero's document worker",
    reason: "Finds the citations in PDFs. It's a Git submodule, with more inside it.",
    needs: ["git"],
    // The innermost ones are checked out last.
    isDone: () =>
      ["structured-document-text", "pdf.js"].every((name) => fs.existsSync(`${documentWorker}/${name}/package.json`)),
    commands: [["git", "submodule", "update", "--init", "--recursive"]],
  },
  {
    title: "Emscripten",
    reason: `Compiles the engine that reflows PDFs to WebAssembly. It goes in ${emsdkFolder}, and takes over 1 GB.`,
    needs: ["git"],
    isDone: () => fs.existsSync(path.join(emsdkFolder, "upstream/emscripten/cmake/Modules/Platform/Emscripten.cmake")),
    commands: [
      ...(fs.existsSync(emsdk)
        ? []
        : [["git", "clone", "https://github.com/emscripten-core/emsdk.git", emsdkFolder] satisfies [string, ...string[]]]),
      [emsdk, "install", EMSCRIPTEN_VERSION],
      [emsdk, "activate", EMSCRIPTEN_VERSION],
    ],
  },
  {
    title: "pnpm",
    reason: "Installs the JavaScript packages, and runs this project's scripts.",
    isDone: () => canRun("pnpm"),
    commands: [["npm", "install", "--global", "pnpm@10"]],
  },
  ...androidSteps,
];
