import { action, computed, observable } from "mobx";

/** Which of the posts on screen are selected, across however many lists share it. */
export class PostSelection {
  private readonly shown = observable.set<number>();
  private readonly selected = observable.set<number>();

  @computed get ids(): number[] {
    return [...this.selected];
  }

  @computed get hasPosts(): boolean {
    return this.shown.size > 0;
  }

  isSelected(postId: number): boolean {
    return this.selected.has(postId);
  }

  @action toggle(postId: number): void {
    if (!this.selected.delete(postId)) this.selected.add(postId);
  }

  @action clear(): void {
    this.selected.clear();
  }

  @action show(postId: number): void {
    this.shown.add(postId);
  }

  /** A post that's no longer listed can't stay selected, or it would be changed without being seen. */
  @action hide(postId: number): void {
    this.shown.delete(postId);
    this.selected.delete(postId);
  }
}
