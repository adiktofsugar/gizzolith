import { inject, injectable } from "@needle-di/core";
import { FeedStore } from "./FeedStore.ts";
import type { Priority } from "./priority.ts";
import { Library, type ReadingProgress } from "./Library.ts";
import { tidyListName } from "./list-name.ts";

/** Changes what's known about a post besides what its feed says, and has lists reload to match. */
@injectable()
export class PostEditor {
  constructor(
    private readonly library = inject(Library),
    private readonly feeds = inject(FeedStore),
  ) {}

  /** Creates the list if there's none with that name. If the post is in it already, this only changes its note. */
  async saveToList(postId: number, listName: string, typedNote: string): Promise<void> {
    const name = tidyListName(listName);
    const note = typedNote.trim() || null;
    await this.library.saveToList(postId, name, note);
    this.feeds.reportPostsChanged();
  }

  async removeFromList(postId: number, listId: number): Promise<void> {
    await this.library.removeFromList(postId, listId);
    this.feeds.reportPostsChanged();
  }

  async setPriority(postId: number, priority: Priority): Promise<void> {
    await this.library.setPriority(postId, priority);
    this.feeds.reportPostsChanged();
  }

  async clearPriorities(postIds: number[]): Promise<void> {
    await this.library.clearPriorities(postIds);
    this.feeds.reportPostsChanged();
  }

  async markDone(postId: number): Promise<void> {
    await this.library.markDone(postId);
    this.feeds.reportPostsChanged();
  }

  async markNotDone(postId: number): Promise<void> {
    await this.library.markNotDone(postId);
    this.feeds.reportPostsChanged();
  }

  async resetReadPercent(postId: number): Promise<void> {
    await this.library.resetReadPercent(postId);
    this.feeds.reportPostsChanged();
  }

  async saveProgress(postId: number, progress: ReadingProgress): Promise<void> {
    await this.library.saveProgress(postId, progress);
    this.feeds.reportPostsChanged();
  }
}
