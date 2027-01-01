import { inject, injectable } from "@needle-di/core";
import { flow, flowResult, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { ContentCache } from "./ContentCache.ts";
import type { ContentKey } from "./ContentFiles.ts";
import { Library, type Post } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";
import { trimPostOpening } from "./post-opening.ts";

const MAX_LENGTH = 500;
/** Leaves room for a repeated title, which is removed. */
const READ_LENGTH = MAX_LENGTH * 2;

type TitledPost = Pick<Post, "id" | "title">;

function describeKey({ feedUrl, guid }: ContentKey): string {
  return JSON.stringify([feedUrl, guid]);
}

/** The opening lines of posts that are shown with more than their title. */
@injectable()
export class PostOpeningStore {
  /** By post. Those without any text are missing. */
  @observableRef accessor postOpenings: ReadonlyMap<number, string> = new Map();
  readonly asyncStates = { load: new AsyncState() };

  private latestRequest = 0;

  constructor(
    private readonly library = inject(Library),
    private readonly contents = inject(ContentCache),
  ) {}

  load(posts: TitledPost[]): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchPostOpenings(posts)));
  }

  @flow private *fetchPostOpenings(posts: TitledPost[]) {
    this.latestRequest += 1;
    const request = this.latestRequest;
    const postOpenings = yield* mobxFlow(this.readPostOpenings(posts));
    if (request === this.latestRequest) this.postOpenings = postOpenings;
  }

  private async readPostOpenings(posts: TitledPost[]): Promise<Map<number, string>> {
    const postOpenings = new Map<number, string>();
    if (posts.length === 0) return postOpenings;
    const keys = await this.library.listContentKeys(posts.map((post) => post.id));
    const found = await this.contents.findPostOpenings(keys, READ_LENGTH);
    const textByKey = new Map(found.map((row) => [describeKey(row), row.postOpening]));
    const titles = new Map(posts.map((post) => [post.id, post.title]));
    for (const key of keys) {
      const text = textByKey.get(describeKey(key)) ?? "";
      const postOpening = trimPostOpening(text, titles.get(key.id)!, MAX_LENGTH);
      if (postOpening !== "") postOpenings.set(key.id, postOpening);
    }
    return postOpenings;
  }
}
