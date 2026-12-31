import { inject, injectable } from "@needle-di/core";
import { FeedStore } from "./FeedStore.ts";
import type { Priority } from "./priority.ts";
import { Library, type ReadingProgress } from "./Library.ts";
import { normalizeTags } from "./tags.ts";

/** Changes what's known about a post besides what its feed says, and has lists reload to match. */
@injectable()
export class PostEditor {
  constructor(
    private readonly library = inject(Library),
    private readonly feeds = inject(FeedStore),
  ) {}

  async setTags(postId: number, typedTags: string[]): Promise<void> {
    await this.library.setTags(postId, normalizeTags(typedTags));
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
