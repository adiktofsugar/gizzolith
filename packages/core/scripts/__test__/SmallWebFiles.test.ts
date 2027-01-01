import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { VECTOR_SIZE } from "../../src/SmallWebWordVectors.ts";
import { type IndexedFeed, SmallWebFiles } from "../SmallWebFiles.ts";

function indexedFeed(url: string, fill: number): IndexedFeed {
  return { url, title: url, description: null, siteUrl: null, vector: new Int8Array(VECTOR_SIZE).fill(fill) };
}

describe("SmallWebFiles", () => {
  let directory: string;
  let files: SmallWebFiles;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "small-web-files-"));
    files = new SmallWebFiles(directory);
  });

  afterEach(() => fs.rmSync(directory, { recursive: true }));

  it("has no feeds before the first save", () => {
    expect(files.readFeeds()).toEqual([]);
  });

  it("sorts the feeds, and keeps each one's vector with it", () => {
    const a = indexedFeed("https://a.example/", 1);
    const b = indexedFeed("https://b.example/", -2);
    files.saveFeeds([b, a]);
    expect(files.readFeeds()).toEqual([a, b]);
  });

  it("refuses a list that no longer matches its vectors", () => {
    files.saveFeeds([indexedFeed("https://a.example/", 1)]);
    fs.appendFileSync(path.join(directory, "small-web-feeds.tsv"), "https://b.example/\tB\t\t\n");
    expect(() => files.readFeeds()).toThrow("There are 2 saved feeds, but 1 vectors");
  });
});
