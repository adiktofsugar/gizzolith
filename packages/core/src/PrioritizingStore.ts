import { inject, injectable } from "@needle-di/core";
import { action, computed, flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState } from "./AsyncState.ts";
import type { Priority } from "./priority.ts";
import { Library, type Post } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";

/** Shared by the whole app, so a session is still there after opening one of its posts to read. */
@injectable()
export class PrioritizingStore {
  @observableRef accessor posts: Post[] = [];
  @observable accessor position = 0;

  readonly asyncStates = { choose: new AsyncState() };

  constructor(private readonly library = inject(Library)) {}

  @computed get post(): Post | null {
    return this.posts[this.position] ?? null;
  }

  @action start(posts: Post[]): void {
    this.posts = posts;
    this.position = 0;
    this.asyncStates.choose.clearError();
  }

  async choose(priority: Priority): Promise<void> {
    const { post } = this;
    const { choose } = this.asyncStates;
    if (choose.isLoading || !post) return;
    await choose.run(() => flowResult(this.saveAndContinue(post, priority)));
  }

  @flow private *saveAndContinue(post: Post, priority: Priority) {
    yield* mobxFlow(this.library.setPriority(post.id, priority));
    const isLast = this.position === this.posts.length - 1;
    if (isLast) yield* mobxFlow(this.library.saveLastPrioritized());
    this.position += 1;
  }
}
