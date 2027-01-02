import { FeedStore, type Library, type PostDetails, PostEditor, type SavedPlace, SavedListStore } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { AddToList } from "../AddToList.tsx";

describe("AddToList", () => {
  const saveToList = vi.fn();
  const onChange = vi.fn();
  const user = userEvent.setup();

  beforeEach(() => {
    saveToList.mockReset();
    onChange.mockReset();
  });

  async function openForm(savedIn: SavedPlace[] = []): Promise<HTMLElement> {
    const lists = [{ id: 1, name: "Favorites", postCount: 0 }, { id: 2, name: "Recipes", postCount: 3 }];
    const library = { listSavedLists: async () => lists } as unknown as Library;
    const feeds = { revision: 0 } as unknown as FeedStore;
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, feeds],
      [PostEditor, { saveToList }],
      [SavedListStore, new SavedListStore(library, feeds)],
    ]);
    render(
      <MockServiceProvider services={services}>
        <AddToList post={{ id: 7, savedIn } as unknown as PostDetails} onChange={onChange} />
      </MockServiceProvider>,
    );
    await user.click(screen.getByRole("button", { name: "Add to list" }));
    return screen.getByRole("combobox", { name: "List" });
  }

  it("saves to a list that was picked, with a note, then offers to add to another", async () => {
    await openForm();
    await user.click(await screen.findByRole("option", { name: "Recipes" }));
    await user.type(screen.getByRole("textbox", { name: "Note" }), "With less salt");
    expect(saveToList).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(saveToList).toHaveBeenCalledExactlyOnceWith(7, "Recipes", "With less salt");
    expect(onChange).toHaveBeenCalledOnce();
    expect(await screen.findByRole("button", { name: "Add to list" })).toBeTruthy();
  });

  it("offers to create a list only when there's none with that name", async () => {
    const list = await openForm();
    await screen.findByRole("option", { name: "Favorites" });
    await user.type(list, "favorites");
    expect(screen.queryByRole("option", { name: /^Create/ })).toBeNull();
    await user.clear(list);
    await user.type(list, "Yard work");
    await user.click(await screen.findByRole("option", { name: 'Create "Yard work"' }));
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(saveToList).toHaveBeenCalledExactlyOnceWith(7, "Yard work", "");
  });

  it("leaves out lists the post is in, so their notes can't be replaced by accident", async () => {
    const list = await openForm([{ listId: 1, listName: "Favorites", note: "Keep me" }]);
    await screen.findByRole("option", { name: "Recipes" });
    expect(screen.queryByRole("option", { name: "Favorites" })).toBeNull();
    await user.type(list, "favorites");
    expect(screen.getByText("This post is already in Favorites")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Save" })).toHaveProperty("disabled", true);
  });

  it("keeps what was typed when saving fails", async () => {
    saveToList.mockRejectedValue(new Error("The disk is full"));
    const list = await openForm();
    await user.type(list, "Recipes");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByText("The disk is full")).toBeTruthy();
    expect(list).toHaveProperty("value", "Recipes");
  });
});
