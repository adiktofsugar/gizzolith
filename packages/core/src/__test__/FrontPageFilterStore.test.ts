import { observable, runInAction } from "mobx";
import { beforeEach, describe, expect, it } from "vitest";
import type { FeedStore } from "../FeedStore.ts";
import { FrontPageFilterStore } from "../FrontPageFilterStore.ts";
import type { SavedListStore } from "../SavedListStore.ts";

const UNFILTERED = { prioritized: true, unfinished: true };

describe("FrontPageFilterStore", () => {
  const feeds = observable({ feeds: [{ id: 1 }] });
  const savedLists = observable({ lists: [{ id: 2 }] });
  let store: FrontPageFilterStore;

  beforeEach(() => {
    runInAction(() => {
      feeds.feeds = [{ id: 1 }];
      savedLists.lists = [{ id: 2 }];
    });
    store = new FrontPageFilterStore(feeds as unknown as FeedStore, savedLists as unknown as SavedListStore);
  });

  it("combines every filter, until they're cleared", () => {
    expect(store.isActive).toBe(false);
    expect(store.postFilter).toEqual(UNFILTERED);

    store.setPriorities(["high", "low"]);
    store.setFeed(1);
    store.setList(2);
    store.setShowsDone(true);
    expect(store.isActive).toBe(true);
    expect(store.postFilter).toEqual({
      prioritized: true,
      unfinished: false,
      priorities: ["high", "low"],
      feedId: 1,
      savedTo: 2,
    });

    store.clear();
    expect(store.isActive).toBe(false);
    expect(store.postFilter).toEqual(UNFILTERED);
  });

  it("ignores a feed or list that's gone", () => {
    store.setFeed(1);
    store.setList(2);
    runInAction(() => {
      feeds.feeds = [];
      savedLists.lists = [];
    });
    expect(store.isActive).toBe(false);
    expect(store.postFilter).toEqual(UNFILTERED);
  });
});
