import { inject, injectable } from "@needle-di/core";
import { action, computed, observable, observableRef } from "mobx";
import { FeedStore } from "./FeedStore.ts";
import type { PostFilter } from "./Library.ts";
import type { Priority } from "./priority.ts";
import { SavedListStore } from "./SavedListStore.ts";

/** What the front page is narrowed down to. It's kept until the app closes, so opening a post doesn't lose it. */
@injectable()
export class FrontPageFilterStore {
  /** Empty for any priority. */
  @observableRef accessor priorities: Priority[] = [];
  @observable accessor showsDone = false;
  @observable private accessor chosenFeedId: number | null = null;
  @observable private accessor chosenListId: number | null = null;

  constructor(
    private readonly feeds = inject(FeedStore),
    private readonly savedLists = inject(SavedListStore),
  ) {}

  /** Null for any feed, which includes when the chosen one has been removed. */
  @computed get feedId(): number | null {
    const isThere = this.feeds.feeds.some((feed) => feed.id === this.chosenFeedId);
    return isThere ? this.chosenFeedId : null;
  }

  /** Null for posts in any list or none, which includes when the chosen list has been deleted. */
  @computed get listId(): number | null {
    const isThere = this.savedLists.lists.some((list) => list.id === this.chosenListId);
    return isThere ? this.chosenListId : null;
  }

  @computed get isActive(): boolean {
    return this.priorities.length > 0 || this.feedId !== null || this.listId !== null || this.showsDone;
  }

  @computed get postFilter(): PostFilter {
    return {
      prioritized: true,
      unfinished: !this.showsDone,
      priorities: this.priorities.length > 0 ? this.priorities : undefined,
      feedId: this.feedId ?? undefined,
      savedTo: this.listId ?? undefined,
    };
  }

  @action setPriorities(priorities: Priority[]): void {
    this.priorities = priorities;
  }

  @action setFeed(feedId: number | null): void {
    this.chosenFeedId = feedId;
  }

  @action setList(listId: number | null): void {
    this.chosenListId = listId;
  }

  @action setShowsDone(showsDone: boolean): void {
    this.showsDone = showsDone;
  }

  @action clear(): void {
    this.priorities = [];
    this.chosenFeedId = null;
    this.chosenListId = null;
    this.showsDone = false;
  }
}
