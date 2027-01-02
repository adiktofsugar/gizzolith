import { FeedStore, type Library, type SavedList, SavedListStore } from "@feed-reader/core";
import type { Token } from "@needle-di/core";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MockServiceProvider } from "../../../test-support/MockServiceProvider.tsx";
import { ListsPage } from "../ListsPage.tsx";

describe("ListsPage", () => {
  const user = userEvent.setup();
  const createList = vi.fn();
  const renameList = vi.fn();
  const deleteList = vi.fn();

  beforeEach(() => {
    const lists: SavedList[] = [{ id: 1, name: "Favorites", postCount: 1 }, { id: 2, name: "Recipes", postCount: 3 }];
    for (const change of [createList, renameList, deleteList]) change.mockReset();
    const library = { listSavedLists: async () => lists, createList, renameList, deleteList } as unknown as Library;
    const feeds = { revision: 0, reportPostsChanged: () => {} } as unknown as FeedStore;
    const services = new Map<Token<unknown>, unknown>([
      [FeedStore, feeds],
      [SavedListStore, new SavedListStore(library, feeds)],
    ]);
    render(
      <MockServiceProvider services={services}>
        <ListsPage />
      </MockServiceProvider>,
    );
  });

  it("links to each list, with how many posts it has", async () => {
    const [favorites, recipes] = await screen.findAllByRole("listitem");
    expect(within(favorites!).getByText("1 post")).toBeTruthy();
    expect(within(recipes!).getByRole("link", { name: "Recipes" })).toHaveProperty("pathname", "/lists/2");
  });

  it("creates a list, unless the name is taken", async () => {
    await screen.findByRole("link", { name: "Recipes" });
    await user.click(screen.getByRole("button", { name: "New list" }));
    const name = screen.getByRole("textbox", { name: "List name" });
    await user.type(name, "recipes{Enter}");
    expect(await screen.findByText("You already have a list called Recipes")).toBeTruthy();
    await user.clear(name);
    await user.type(name, "Later{Enter}");
    expect(createList).toHaveBeenCalledExactlyOnceWith("Later");
    expect(screen.queryByRole("textbox", { name: "List name" })).toBeNull();
  });

  it("renames a list", async () => {
    await user.click(await screen.findByRole("button", { name: "Rename Recipes" }));
    await user.type(screen.getByRole("textbox", { name: "List name" }), " to try{Enter}");
    expect(renameList).toHaveBeenCalledExactlyOnceWith(2, "Recipes to try");
  });

  it("asks before deleting a list", async () => {
    await user.click(await screen.findByRole("button", { name: "Delete Recipes" }));
    const dialog = within(await screen.findByRole("dialog", { name: "Delete Recipes?" }));
    expect(deleteList).not.toHaveBeenCalled();
    await user.click(dialog.getByRole("button", { name: "Delete" }));
    expect(deleteList).toHaveBeenCalledExactlyOnceWith(2);
  });
});
