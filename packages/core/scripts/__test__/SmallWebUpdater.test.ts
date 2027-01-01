import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FeedParser } from "../../src/FeedParser.ts";
import { VECTOR_SIZE } from "../../src/SmallWebWordVectors.ts";
import { FakeHttp } from "../../test-support/FakeHttp.ts";
import { rssDocument } from "../../test-support/sample-feeds.ts";
import { readWordVectors } from "../../test-support/small-web.ts";
import { SmallWebFeedReader } from "../SmallWebFeedReader.ts";
import { type IndexedFeed, SmallWebFiles } from "../SmallWebFiles.ts";
import { SmallWebUpdater, SOURCE_URL } from "../SmallWebUpdater.ts";

const A = "https://a.example/feed";
const B = "https://b.example/feed";
const C = "https://c.example/feed";
const words = readWordVectors();

describe("SmallWebUpdater", () => {
  let directory: string;
  let files: SmallWebFiles;
  let http: FakeHttp;
  let reader: SmallWebFeedReader;
  let updater: SmallWebUpdater;

  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    directory = fs.mkdtempSync(path.join(os.tmpdir(), "small-web-updater-"));
    http = new FakeHttp();
    files = new SmallWebFiles(directory);
    reader = new SmallWebFeedReader(http, words, new FeedParser());
    updater = new SmallWebUpdater(http, reader, files);
    http.pages.set(A, { body: rssDocument("Alpha") });
    http.pages.set(B, { body: rssDocument("Beta") });
    http.pages.set(C, { body: rssDocument("Gamma") });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(directory, { recursive: true });
  });

  function listFeeds(...urls: string[]): void {
    http.pages.set(SOURCE_URL, { body: urls.join("\n") });
  }

  function savedTitles(): Record<string, string | null> {
    return Object.fromEntries(files.readFeeds().map((feed) => [feed.url, feed.title]));
  }

  function requestedFeeds(): string[] {
    return http.requests.map((request) => request.url).filter((url) => url !== SOURCE_URL);
  }

  it("reads every feed the first time, even with several on a line", async () => {
    listFeeds(`${B}    ${A}`, "", "not-an-address", C, A);
    await updater.update();
    expect(savedTitles()).toEqual({ [A]: "Alpha", [B]: "Beta", [C]: "Gamma" });
    expect(requestedFeeds()).toHaveLength(3);
  });

  it("only reads new feeds, removes the ones that are gone, and leaves the others as they were", async () => {
    listFeeds(A, B);
    await updater.update();
    const savedB = files.readFeeds().find((feed) => feed.url === B);

    http.requests.length = 0;
    http.pages.set(B, { body: rssDocument("Renamed") });
    listFeeds(B, C);
    await updater.update();
    expect(savedTitles()).toEqual({ [B]: "Beta", [C]: "Gamma" });
    expect(files.readFeeds().find((feed) => feed.url === B)).toEqual(savedB);
    expect(requestedFeeds()).toEqual([C]);
  });

  it("saves only the address of a feed that fails twice", async () => {
    http.unreachable.add(A);
    listFeeds(A, B);
    await updater.update();
    const unread: IndexedFeed = {
      url: A,
      title: null,
      description: null,
      siteUrl: null,
      vector: new Int8Array(VECTOR_SIZE),
    };
    expect(files.readFeeds()[0]).toEqual(unread);
    expect(requestedFeeds().filter((url) => url === A)).toHaveLength(2);
  });

  it("only tries unread feeds again when asked to", async () => {
    http.unreachable.add(A);
    listFeeds(A, B);
    await updater.update();
    http.unreachable.clear();
    http.requests.length = 0;

    await updater.update();
    expect(requestedFeeds()).toEqual([]);
    await updater.update({ retryUnread: true });
    expect(requestedFeeds()).toEqual([A]);
    expect(savedTitles()).toEqual({ [A]: "Alpha", [B]: "Beta" });
  });

  it("continues from the last save after an interruption", async () => {
    const save = files.saveFeeds.bind(files);
    vi.spyOn(files, "saveFeeds").mockImplementationOnce((feeds) => {
      save(feeds);
      throw new Error("interrupted");
    });
    const savingUpdater = new SmallWebUpdater(http, reader, files, 2);
    listFeeds(A, B, C);
    await expect(savingUpdater.update()).rejects.toThrow("interrupted");
    expect(files.readFeeds()).toHaveLength(2);

    http.requests.length = 0;
    await updater.update();
    expect(requestedFeeds()).toHaveLength(1);
    expect(savedTitles()).toEqual({ [A]: "Alpha", [B]: "Beta", [C]: "Gamma" });
  });

  it("changes nothing if Kagi's list can't be downloaded, or is suspiciously short", async () => {
    listFeeds(A, B, C);
    await updater.update();
    listFeeds(A);
    await expect(updater.update()).rejects.toThrow("only has 1 feeds, but 3 are saved");
    http.pages.delete(SOURCE_URL);
    await expect(updater.update()).rejects.toThrow("HTTP 404");
    expect(Object.keys(savedTitles())).toEqual([A, B, C]);
  });
});
