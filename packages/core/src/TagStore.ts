import { inject, injectable } from "@needle-di/core";
import { observable, observableRef, runInAction } from "mobx";
import { Library, type TagCount } from "./Library.ts";

/** The tags in use, for browsing and for suggesting while typing. */
@injectable()
export class TagStore {
  @observableRef accessor tags: TagCount[] = [];
  @observable accessor isLoaded = false;

  constructor(private readonly library = inject(Library)) {}

  async load(): Promise<void> {
    const tags = await this.library.listTags();
    runInAction(() => {
      this.tags = tags;
      this.isLoaded = true;
    });
  }
}
