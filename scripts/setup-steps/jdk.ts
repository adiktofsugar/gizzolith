import fs from "node:fs";
import path from "node:path";
import { onWindows, read } from "./command.ts";

export const JDK_REASON = 
  "Android apps are built with it. Only version 21 has been tried. If you have one already, select it instead.";
export const SELECT_JDK =
  "Java is still one that can't compile, or isn't found. Use a new terminal, or set JAVA_HOME to the new one.";

/** Finds the Java that Gradle would use. */
function findJavaHome(): string | null {
  if (process.env.JAVA_HOME) return process.env.JAVA_HOME;
  const settings = read("java", "-XshowSettings:properties", "-version");
  return settings?.match(/java\.home = (.+)/)?.[1]?.trim() ?? null;
}

/** Many installations of Java can only run programs, and Gradle needs one that compiles. */
export function hasJdk(): boolean {
  const javaHome = findJavaHome();
  const compiler = onWindows ? "bin/javac.exe" : "bin/javac";
  return javaHome !== null && fs.existsSync(path.join(javaHome, compiler));
}
