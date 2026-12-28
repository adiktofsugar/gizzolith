export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  // Some errors, such as Node's AggregateError, have no message of their own.
  return error.message || error.name;
}
