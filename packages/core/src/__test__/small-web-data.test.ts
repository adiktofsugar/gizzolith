import { Container } from "@needle-di/core";
import { describe, expect, it, vi } from "vitest";
import { SMALL_WEB_FEEDS } from "../small-web-data.ts";
import { SmallWebIndex } from "../SmallWebIndex.ts";
import { SmallWebVectorFiles } from "../SmallWebVectorFiles.ts";

describe("the Small Web data's tokens", () => {
  it("load the files when the index is first asked for, only once, and again after failing", async () => {
    const loadWords = vi.fn(async () => new Int8Array());
    const loadFeeds = vi.fn(async () => new Int8Array());
    const container = new Container();
    container.bindAll(
      { provide: SmallWebVectorFiles, useValue: { loadWords, loadFeeds } },
      { provide: SMALL_WEB_FEEDS, useValue: [] },
    );
    const loadIndex = container.getAsync(SmallWebIndex, { lazy: true });
    expect(loadFeeds).not.toHaveBeenCalled();

    loadFeeds.mockRejectedValueOnce(new Error("No vectors"));
    await expect(loadIndex()).rejects.toThrow("No vectors");
    const [first, second] = await Promise.all([loadIndex(), loadIndex()]);
    expect(first).toBe(second);
    expect(loadFeeds).toHaveBeenCalledTimes(2);
    expect(loadWords).toHaveBeenCalledOnce();
  });
});
