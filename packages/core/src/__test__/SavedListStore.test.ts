import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { resultOf } from "../../test-support/result-of.ts";
import type { FeedStore } from "../FeedStore.ts";
import { Library } from "../Library.ts";
import { SavedListStore } from "../SavedListStore.ts";

describe("SavedListStore", () => {
  const reportPostsChanged = vi.fn();
  let store: SavedListStore;

  beforeEach(async () => {
    reportPostsChanged.mockReset();
    const databases = await MigratedDatabases.create();
    const library = new Library(databases.library, new FakeClock());
    store = new SavedListStore(library, { reportPostsChanged } as unknown as FeedStore);
    await resultOf(store.load());
  });

  function names(): string[] {
    return store.lists.map((list) => list.name);
  }

  it("creates, renames and deletes lists, and has posts reload", async () => {
    await resultOf(store.create("  Yard   work "));
    expect(names()).toEqual(["Favorites", "Yard work"]);
    const favorites = store.findByName(" favorites")!;
    await resultOf(store.rename(favorites.id, "FAVORITES"));
    expect(names()).toEqual(["FAVORITES", "Yard work"]);
    await resultOf(store.delete(favorites.id));
    expect(names()).toEqual(["Yard work"]);
    expect(reportPostsChanged).toHaveBeenCalledTimes(3);
  });

  it("refuses names that are blank or taken", async () => {
    await store.create(" ");
    expect(store.asyncStates.create.error).toEqual(new Error("A list needs a name"));
    await store.create("favorites");
    expect(store.asyncStates.create.error).toEqual(new Error("You already have a list called Favorites"));
    await resultOf(store.create("Later"));
    await store.rename(store.findByName("Later")!.id, "Favorites");
    expect(store.asyncStates.rename.error).toEqual(new Error("You already have a list called Favorites"));
    expect(names()).toEqual(["Favorites", "Later"]);
  });
});
