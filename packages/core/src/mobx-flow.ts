/** Waits for a promise inside a MobX flow. Unlike a plain `yield`, `yield*` with this keeps the result's type. */
export function* mobxFlow<Result>(promise: Promise<Result>): Generator<Promise<Result>, Result, Result> {
  return yield promise;
}
