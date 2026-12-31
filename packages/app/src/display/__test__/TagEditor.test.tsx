import { FeedStore, type PostDetails, PostEditor, TagStore } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { TagEditor } from "../TagEditor.tsx";

describe("TagEditor", () => {
  const setTags = vi.fn();
  const user = userEvent.setup();

  beforeEach(() => {
    setTags.mockReset();
    const usedTags = [{ name: "type theory", postCount: 3 }];
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, { revision: 0 }],
      [PostEditor, { setTags }],
      [TagStore, { tags: usedTags, load: async () => {} }],
    ]);
    render(
      <MockServiceProvider services={services}>
        <TagEditor post={{ id: 1, tags: ["ai"] } as PostDetails} />
      </MockServiceProvider>,
    );
  });

  it("adds typed and suggested tags", async () => {
    await user.type(screen.getByRole("combobox", { name: "Tags" }), "Rust{Enter}");
    expect(setTags).toHaveBeenLastCalledWith(1, ["ai", "rust"]);
    await user.click(await screen.findByRole("option", { name: "type theory" }));
    expect(setTags).toHaveBeenLastCalledWith(1, ["ai", "rust", "type theory"]);
  });

  it("puts tags back when saving fails", async () => {
    setTags.mockRejectedValue(new Error("offline"));
    await user.type(screen.getByRole("combobox", { name: "Tags" }), "rust{Enter}");
    expect(await screen.findByText("offline")).toBeTruthy();
    expect(screen.queryByText("rust")).toBeNull();
    expect(screen.getByText("ai")).toBeTruthy();
  });
});
