import { inject, injectable } from "@needle-di/core";
import { FeedStore } from "./FeedStore.ts";
import type { Excitement } from "./excitement.ts";
import { Library } from "./Library.ts";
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

  async setExcitement(postId: number, excitement: Excitement): Promise<void> {
    await this.library.setExcitement(postId, excitement);
    this.feeds.reportPostsChanged();
  }

  async clearExcitement(postId: number): Promise<void> {
    await this.library.clearExcitement(postId);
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

  async saveReadPercent(postId: number, percent: number): Promise<void> {
    await this.library.saveReadPercent(postId, percent);
    this.feeds.reportPostsChanged();
  }
}
