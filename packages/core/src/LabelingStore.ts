import { inject, injectable } from "@needle-di/core";
import { action, computed, observable, observableRef, runInAction } from "mobx";
import type { Excitement } from "./excitement.ts";
import { Library, type Post } from "./Library.ts";

export interface ReturnPlace {
  address: string;
  /** What the page kept in the browser's history, such as the list it was opened from. */
  state?: unknown;
}

/** Shared by the whole app, so a session is still there after opening one of its posts to read. */
@injectable()
export class LabelingStore {
  @observableRef accessor posts: Post[] = [];
  @observable accessor position = 0;
  /** Where to go once every post is labeled. */
  @observableRef accessor returnTo: ReturnPlace = { address: "/" };

  private isSaving = false;

  constructor(private readonly library = inject(Library)) {}

  @computed get post(): Post | null {
    return this.posts[this.position] ?? null;
  }

  @action start(posts: Post[], returnTo: ReturnPlace): void {
    this.posts = posts;
    this.returnTo = returnTo;
    this.position = 0;
  }

  async choose(excitement: Excitement): Promise<void> {
    if (this.isSaving || !this.post) return;
    this.isSaving = true;
    try {
      await this.library.setExcitement(this.post.id, excitement);
      runInAction(() => (this.position += 1));
    } finally {
      this.isSaving = false;
    }
  }

  @action skip(): void {
    if (this.isSaving || !this.post) return;
    this.position += 1;
  }
}
