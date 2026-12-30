import { inject, injectable } from "@needle-di/core";
import { action, computed, observable, observableRef, runInAction } from "mobx";
import type { Priority } from "./priority.ts";
import { Library, type Post } from "./Library.ts";

/** Shared by the whole app, so a session is still there after opening one of its posts to read. */
@injectable()
export class PrioritizingStore {
  @observableRef accessor posts: Post[] = [];
  @observable accessor position = 0;

  private isSaving = false;

  constructor(private readonly library = inject(Library)) {}

  @computed get post(): Post | null {
    return this.posts[this.position] ?? null;
  }

  @action start(posts: Post[]): void {
    this.posts = posts;
    this.position = 0;
  }

  async choose(priority: Priority): Promise<void> {
    if (this.isSaving || !this.post) return;
    this.isSaving = true;
    try {
      await this.library.setPriority(this.post.id, priority);
      const isLast = this.position === this.posts.length - 1;
      if (isLast) await this.library.saveLastPrioritized();
      runInAction(() => (this.position += 1));
    } finally {
      this.isSaving = false;
    }
  }
}
