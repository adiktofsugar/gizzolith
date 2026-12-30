import { beforeEach, describe, expect, it } from "vitest";
import { AsyncState } from "../AsyncState.ts";

describe("AsyncState", () => {
  const failure = new Error("offline");
  let state: AsyncState;

  beforeEach(() => {
    state = new AsyncState();
  });

  it("is loading until every overlapping call has finished", async () => {
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();
    const firstRun = state.run(() => first.promise);
    const secondRun = state.run(() => second.promise);
    second.resolve("second");
    expect(await secondRun).toEqual({ isOk: true, result: "second" });
    expect(state.isLoading).toBe(true);
    first.resolve("first");
    await firstRun;
    expect(state.isLoading).toBe(false);
  });

  it("keeps an error, without rejecting, until the next call", async () => {
    expect(await state.run(() => Promise.reject(failure))).toEqual({ isOk: false, error: failure });
    expect([state.isLoading, state.error]).toEqual([false, failure]);
    const retrying = state.run(async () => {});
    expect(state.error).toBeNull();
    await retrying;
    expect(state.error).toBeNull();
  });

  it("ignores an older call that fails late", async () => {
    const older = Promise.withResolvers<void>();
    const olderRun = state.run(() => older.promise);
    await state.run(async () => {});
    older.reject(failure);
    expect((await olderRun).isOk).toBe(false);
    expect(state.error).toBeNull();
  });
});
