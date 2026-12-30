import type { SharedText } from "../src/SharedText.ts";

export class FakeSharedText implements SharedText {
  private texts: string[] = [];
  private listener: (() => void) | null = null;

  share(text: string): void {
    this.texts.push(text);
    this.listener?.();
  }

  async take(): Promise<string[]> {
    return this.texts.splice(0);
  }

  async onArrival(listener: () => void): Promise<void> {
    this.listener = listener;
  }
}
