import { injectable } from "@needle-di/core";

export interface ListPageScroll {
  scrollY: number;
  /** The list may have been extended to reach that far. */
  postCount: number;
}

/** Where each page with a list was left, until the app closes. Pages are told apart by their address. */
@injectable()
export class ListPageScrollStore {
  private readonly scrolls = new Map<string, ListPageScroll>();

  save(address: string, scroll: ListPageScroll): void {
    this.scrolls.set(address, scroll);
  }

  find(address: string): ListPageScroll | undefined {
    return this.scrolls.get(address);
  }
}
