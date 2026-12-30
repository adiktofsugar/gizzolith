import { action, computed, observable, observableRef } from "mobx";

export type Outcome<Result> = { isOk: true; result: Result } | { isOk: false; error: unknown };

/** Follows one of a store's operations, so components can show that it's running or has failed. */
export class AsyncState {
  /** From the latest call, or null if it hasn't failed. */
  @observableRef accessor error: unknown = null;

  @observable private accessor runningCount = 0;
  private latestCall = 0;

  /** Calls can overlap, so this lasts until all of them have finished. */
  @computed get isLoading(): boolean {
    return this.runningCount > 0;
  }

  @action clearError(): void {
    this.error = null;
  }

  /** Never rejects. The outcome is for callers with something left to do, such as closing a dialog. */
  async run<Result>(operation: () => Promise<Result>): Promise<Outcome<Result>> {
    const call = this.begin();
    try {
      const result = await operation();
      this.end(call, null);
      return { isOk: true, result };
    } catch (error) {
      this.end(call, error);
      return { isOk: false, error };
    }
  }

  @action private begin(): number {
    this.error = null;
    this.runningCount += 1;
    this.latestCall += 1;
    return this.latestCall;
  }

  @action private end(call: number, error: unknown): void {
    this.runningCount -= 1;
    if (call === this.latestCall) this.error = error;
  }
}
