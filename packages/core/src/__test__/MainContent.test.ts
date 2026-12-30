import { beforeEach, describe, expect, it } from "vitest";
import { FakeClock } from "../../test-support/FakeClock.ts";
import { FakeContentFiles } from "../../test-support/FakeContentFiles.ts";
import { FakeContentReader } from "../../test-support/FakeContentReader.ts";
import { FakeHttp } from "../../test-support/FakeHttp.ts";
import { MigratedDatabases } from "../../test-support/MigratedDatabases.ts";
import { sampleFeed, samplePost } from "../../test-support/sample-feeds.ts";
import { ArticleFetcher } from "../ArticleFetcher.ts";
import { ContentCache } from "../ContentCache.ts";
import { Library, type PostDetails } from "../Library.ts";
import { MainContent, type PreparationOptions } from "../MainContent.ts";

const FEED_URL = "https://a.example/feed";
const POST_URL = "https://a.example/one";
const ARTICLE = "<p>The whole story told at length</p>";
const PDF = "%PDF-Words of a paper";

describe("MainContent", () => {
  let databases: MigratedDatabases;
  let http: FakeHttp;
  let library: Library;
  let contents: ContentCache;
  let mainContent: MainContent;

  beforeEach(async () => {
    databases = await MigratedDatabases.create();
    const clock = new FakeClock();
    http = new FakeHttp();
    library = new Library(databases.library, clock);
    contents = new ContentCache(databases.cache, new FakeContentFiles(), clock);
    mainContent = new MainContent(library, contents, new ArticleFetcher(http), new FakeContentReader());
  });

  async function addPost(html: string | null, url: string | null = POST_URL): Promise<PostDetails> {
    const feed = await library.subscribe({ url: FEED_URL, title: "Alpha", siteUrl: null });
    const parsed = samplePost("One", { html, url });
    const edited = await contents.saveFeedContent(FEED_URL, [parsed]);
    await library.saveFetchedFeed(feed.id, sampleFeed("Alpha", [parsed]), { etag: null, lastModified: null });
    await library.markContentOutdated(feed.id, edited);
    const [post] = await library.listPosts({}, 1);
    return (await library.findPost(feed.id, post!.id))!;
  }

  function prepare(post: PostDetails, options: PreparationOptions = {}) {
    return mainContent.prepare(post, options, () => {});
  }

  async function savedText(): Promise<unknown> {
    const rows = await databases.cache.query({ sql: "SELECT text FROM content_text" });
    return rows[0]?.[0];
  }

  it.each([
    ["the site when the feed has a teaser", "<p>The story</p>", ARTICLE, "site"],
    ["the site when the feed has nothing", null, ARTICLE, "site"],
    ["the site when it's a PDF", `<p>${"Comments about it. ".repeat(50)}</p>`, PDF, "site"],
    ["the feed when the site adds nothing", ARTICLE, ARTICLE, "feed"],
    ["the feed when it's only a picture", `<img src="comic.png">`, ARTICLE, "feed"],
    ["the feed when the site has no article", "<p>The story</p>", "<p></p>", "feed"],
    ["the feed when the site stops at a paywall", ARTICLE, "<p>Subscribe to continue</p>", "feed"],
    ["the feed when neither has anything", null, "", "feed"],
  ])("picks %s", async (_description, html, body, source) => {
    http.pages.set(POST_URL, { body });
    const post = await addPost(html);
    expect(await prepare(post)).toMatchObject({ status: "ready", source });
  });

  it("uses the feed, without downloading anything, for a post without an address", async () => {
    const post = await addPost(ARTICLE, null);
    expect(await prepare(post)).toMatchObject({ status: "ready", source: "feed", wordCount: 6 });
    expect(http.requests).toEqual([]);
    expect(await mainContent.findSources(post)).toEqual(["feed"]);
  });

  it("saves the text of whichever format it picked, and loads it without the site", async () => {
    http.pages.set(POST_URL, { body: PDF });
    const post = await addPost("<p>Comments</p>");
    expect(await prepare(post)).toMatchObject({ wordCount: 4 });
    expect(await savedText()).toBe("Words of a paper");

    http.unreachable.add(POST_URL);
    expect(await mainContent.load(post, "site")).toEqual({ kind: "pdf", contents: new TextEncoder().encode(PDF) });
    await prepare(post, { choice: "feed" });
    expect(await savedText()).toBe("Comments");
  });

  it("prepares a post from its site once what its feed contained was deleted", async () => {
    http.pages.set(POST_URL, { body: ARTICLE });
    const post = await addPost(ARTICLE);
    expect(await prepare(post)).toMatchObject({ source: "feed" });
    await contents.deleteAllFeedContent();
    expect(await mainContent.load(post, "feed")).toBeNull();
    expect(await prepare(post)).toMatchObject({ source: "site", wordCount: 6 });
  });

  it("switches back to what was downloaded without downloading it again", async () => {
    http.pages.set(POST_URL, { body: ARTICLE });
    const post = await addPost("<p>The story</p>");
    await prepare(post);
    await prepare(post, { choice: "feed" });
    expect(await prepare(post, { choice: "site", reuseDownload: true })).toMatchObject({ source: "site" });
    expect(http.requests).toHaveLength(1);
  });

  it("keeps the reader's choice when the feed edits the post, until it's forgotten", async () => {
    http.pages.set(POST_URL, { body: ARTICLE });
    await prepare(await addPost("<p>The story</p>"), { choice: "feed" });
    const edited = await addPost("<p>The new story</p>");
    expect(await library.listUnprepared(false)).toMatchObject([{ id: edited.id, isReady: true }]);
    expect(await prepare(edited)).toMatchObject({ source: "feed", wordCount: 3 });
    expect(await library.listUnprepared(false)).toEqual([]);

    await mainContent.forget(edited);
    expect(await prepare(edited)).toMatchObject({ source: "site" });
  });

  it("fails rather than settle for the feed, which the reader can still choose", async () => {
    http.pages.set(POST_URL, { status: 403 });
    const post = await addPost("<p>The story</p>");
    const failure = { status: "failed", source: null, problem: "The site answered with HTTP 403" };
    expect(await prepare(post)).toMatchObject(failure);
    expect(await mainContent.findSources(post)).toEqual(["feed", "site"]);
    expect(await prepare(post, { choice: "feed" })).toMatchObject({ status: "ready", source: "feed" });
  });

  it.each([
    ["a damaged PDF", "%PDF-damaged", "The file is damaged or incomplete"],
    ["a page without an article", "", "There's no article on the site's page"],
  ])("fails when the reader chose %s", async (_description, body, problem) => {
    http.pages.set(POST_URL, { body });
    const post = await addPost("<p>The story</p>");
    expect(await prepare(post, { choice: "site" })).toMatchObject({ status: "failed", source: "site", problem });
    expect(await contents.findSiteContent(post)).toBeNull();
  });

  it("keeps earlier content when an edited post can't be downloaded again", async () => {
    http.pages.set(POST_URL, { body: ARTICLE });
    await prepare(await addPost("<p>The story</p>"));
    const edited = await addPost("<p>The new story</p>");
    http.pages.set(POST_URL, { status: 500 });
    expect(await prepare(edited, { keepOnFailure: true })).toMatchObject({ status: "ready", source: "site" });
    expect(await mainContent.load(edited, "site")).toEqual({ kind: "html", html: ARTICLE });
  });

  it("prepares posts of a removed feed only if they're in the reading history", async () => {
    const post = await addPost(ARTICLE);
    await library.removeFeed(post.feedId);
    expect(await library.listUnprepared(false)).toEqual([]);
    await library.recordOpened(post.id);
    expect(await library.listUnprepared(false)).toMatchObject([{ id: post.id }]);
  });

  it("gives up after three failures, not counting times the site couldn't be reached", async () => {
    const post = await addPost(null);
    http.unreachable.add(POST_URL);
    for (let attempt = 0; attempt < 5; attempt += 1) await prepare(post);
    expect(await library.listUnprepared(false)).toEqual([]);
    expect(await library.listUnprepared(true)).toHaveLength(1);

    http.unreachable.clear();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect(await library.listUnprepared(true)).toHaveLength(1);
      await prepare(post);
    }
    expect(await library.listUnprepared(true)).toEqual([]);
  });
});
