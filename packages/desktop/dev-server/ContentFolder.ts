import { createHash, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import type { ContentFileName, ContentKey } from "@feed-reader/core";

/** Keeps each post's files in a folder of its own. */
export class ContentFolder {
  constructor(private readonly root: string) {}

  read(key: ContentKey, name: ContentFileName): ReadableStream | null {
    const filePath = this.filePath(key, name);
    if (!fs.existsSync(filePath)) return null;
    // Node and the DOM describe the same class with types that don't match.
    return Readable.toWeb(fs.createReadStream(filePath)) as ReadableStream;
  }

  async write(key: ContentKey, name: ContentFileName, contents: ReadableStream | null): Promise<void> {
    const filePath = this.filePath(key, name);
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    // Writing under another name first means an interruption can't leave part of a file that looks complete.
    const partialPath = `${filePath}.${randomUUID()}.partial`;
    try {
      const source = contents ? Readable.fromWeb(contents as NodeReadableStream) : Readable.from([]);
      await pipeline(source, fs.createWriteStream(partialPath));
      fs.renameSync(partialPath, filePath);
    } finally {
      fs.rmSync(partialPath, { force: true });
    }
  }

  delete(key: ContentKey, name: ContentFileName): void {
    fs.rmSync(this.filePath(key, name), { force: true });
  }

  private filePath({ feedUrl, guid }: ContentKey, name: ContentFileName): string {
    // Guids can be anything, including text that's too long for a file name or that leads to another folder.
    const folder = createHash("sha256").update(JSON.stringify([feedUrl, guid])).digest("hex");
    return path.join(this.root, folder, name);
  }
}
