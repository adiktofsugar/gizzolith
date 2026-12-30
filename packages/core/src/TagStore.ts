import { inject, injectable } from "@needle-di/core";
import { flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { Library, type TagCount } from "./Library.ts";
import { mobxFlow } from "./mobx-flow.ts";

/** The tags in use, for browsing and for suggesting while typing. */
@injectable()
export class TagStore {
  @observableRef accessor tags: TagCount[] = [];
  @observable accessor isLoaded = false;
  readonly asyncStates = { load: new AsyncState() };

  constructor(private readonly library = inject(Library)) {}

  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchTags()));
  }

  @flow private *fetchTags() {
    this.tags = yield* mobxFlow(this.library.listTags());
    this.isLoaded = true;
  }
}
