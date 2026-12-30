import type { Outcome } from "../src/AsyncState.ts";

/** For operations a test expects to work, so that a failure is reported as itself. */
export async function resultOf<Result>(operation: Promise<Outcome<Result>>): Promise<Result> {
  const outcome = await operation;
  if (!outcome.isOk) throw outcome.error;
  return outcome.result;
}
