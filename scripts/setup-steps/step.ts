import type { Command } from "./command.ts";

export interface Step {
  title: string;
  /** Why it's needed, to help decide whether to install it. */
  reason: string;
  /** Programs that the commands use, from earlier steps. */
  needs?: string[];
  isDone: () => boolean;
  /** Empty when it has to be done by hand. The reason says how. */
  commands: Command[];
  /** What to do when the commands worked and the step still isn't done. */
  ifStillMissing?: string;
}
