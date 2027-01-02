import { inject, injectable } from "@needle-di/core";
import { flow, flowResult, observable, observableRef } from "mobx";
import { AsyncState, type Outcome } from "./AsyncState.ts";
import { FeedStore } from "./FeedStore.ts";
import { Library, type SavedList } from "./Library.ts";
import { tidyListName } from "./list-name.ts";
import { mobxFlow } from "./mobx-flow.ts";

/** The lists that posts can be saved to. `PostEditor` changes what's in them. */
@injectable()
export class SavedListStore {
  @observableRef accessor lists: SavedList[] = [];
  @observable accessor isLoaded = false;
  readonly asyncStates = {
    load: new AsyncState(),
    create: new AsyncState(),
    rename: new AsyncState(),
    delete: new AsyncState(),
  };

  constructor(
    private readonly library = inject(Library),
    private readonly feeds = inject(FeedStore),
  ) {}

  load(): Promise<Outcome<void>> {
    return this.asyncStates.load.run(() => flowResult(this.fetchLists()));
  }

  create(typedName: string): Promise<Outcome<void>> {
    return this.asyncStates.create.run(async () => {
      const name = this.checkName(typedName);
      await this.library.createList(name);
      await this.reloadEverywhere();
    });
  }

  rename(listId: number, typedName: string): Promise<Outcome<void>> {
    return this.asyncStates.rename.run(async () => {
      const name = this.checkName(typedName, listId);
      await this.library.renameList(listId, name);
      await this.reloadEverywhere();
    });
  }

  delete(listId: number): Promise<Outcome<void>> {
    return this.asyncStates.delete.run(async () => {
      await this.library.deleteList(listId);
      await this.reloadEverywhere();
    });
  }

  /** Ignores capitals and extra spaces. */
  findByName(typedName: string): SavedList | null {
    const wanted = tidyListName(typedName).toLowerCase();
    return this.lists.find((list) => list.name.toLowerCase() === wanted) ?? null;
  }

  private checkName(typedName: string, renamedId?: number): string {
    const name = tidyListName(typedName);
    if (!name) throw new Error("A list needs a name");
    const sameName = this.findByName(name);
    if (sameName && sameName.id !== renamedId) throw new Error(`You already have a list called ${sameName.name}`);
    return name;
  }

  private async reloadEverywhere(): Promise<void> {
    await flowResult(this.fetchLists());
    this.feeds.reportPostsChanged();
  }

  @flow private *fetchLists() {
    this.lists = yield* mobxFlow(this.library.listSavedLists());
    this.isLoaded = true;
  }
}
