import type { ContentFileName, ContentFiles, ContentKey } from "../src/ContentFiles.ts";

export class FakeContentFiles implements ContentFiles {
  /** How many more files can be written before the disk is full. */
  remainingWrites = Infinity;
  private readonly files = new Map<string, Uint8Array>();

  async read(key: ContentKey, name: ContentFileName): Promise<Uint8Array | null> {
    return this.files.get(this.path(key, name)) ?? null;
  }

  async write(key: ContentKey, name: ContentFileName, contents: Uint8Array): Promise<void> {
    if (this.remainingWrites === 0) throw new Error("The disk is full");
    this.remainingWrites -= 1;
    this.files.set(this.path(key, name), contents);
  }

  async delete(key: ContentKey, name: ContentFileName): Promise<void> {
    this.files.delete(this.path(key, name));
  }

  private path({ feedUrl, guid }: ContentKey, name: ContentFileName): string {
    return `${feedUrl} ${guid} ${name}`;
  }
}
