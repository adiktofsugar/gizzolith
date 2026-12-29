import { expect, it, vi } from "vitest";
import type { FeedStore } from "../FeedStore.ts";
import type { Library } from "../Library.ts";
import { PostEditor } from "../PostEditor.ts";

it("tidies tags, and has lists reload after every change", async () => {
  const library = {
    setTags: vi.fn(),
    setExcitement: vi.fn(),
    clearExcitement: vi.fn(),
    markDone: vi.fn(),
    markNotDone: vi.fn(),
    saveReadPercent: vi.fn(),
    resetReadPercent: vi.fn(),
  };
  const reportPostsChanged = vi.fn();
  const editor = new PostEditor(library as unknown as Library, { reportPostsChanged } as unknown as FeedStore);

  await editor.setTags(1, ["#Rust"]);
  expect(library.setTags).toHaveBeenCalledWith(1, ["rust"]);
  await editor.setExcitement(1, "high");
  expect(library.setExcitement).toHaveBeenCalledWith(1, "high");
  await editor.clearExcitement(1);
  await editor.markDone(1);
  await editor.markNotDone(1);
  await editor.saveReadPercent(1, 40);
  await editor.resetReadPercent(1);
  expect(reportPostsChanged).toHaveBeenCalledTimes(7);
});
