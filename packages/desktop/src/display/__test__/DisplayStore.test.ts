import { HttpResponse, type Library, type ContentCache, type PostEditor } from "@feed-reader/core";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ArticleCleaner } from "../ArticleCleaner.ts";
import { ArticleFetcher } from "../ArticleFetcher.ts";
import { DisplayStore } from "../DisplayStore.ts";

const POST = {
  id: 1,
  feedId: 7,
  feedTitle: "Alpha",
  feedUrl: "https://a.example/feed",
  guid: "one",
  url: "https://a.example/one",
  title: "Hello",
  author: null,
  date: 0,
  excitement: null,
  lastOpenedAt: null,
  doneAt: null,
  readPercent: null,
  tags: [],
};
const LONG_TEXT = "Plenty of words in the feed. ".repeat(40);
const ARTICLE_PAGE = `<html><head><title>One</title></head><body><nav>Menu</nav>
  <article><h1>One</h1>${`<p>The whole story, <a href="/more">told at length</a>, with commas. ${LONG_TEXT}</p>`.repeat(5)}</article>
  </body></html>`;

function respond(body: string, status = 200): HttpResponse {
  return new HttpResponse({ status, headers: {}, finalUrl: POST.url }, new TextEncoder().encode(body));
}

describe("DisplayStore", () => {
  const findPost = vi.fn();
  const recordOpened = vi.fn();
  const findBody = vi.fn();
  const get = vi.fn();
  const saveReadPercent = vi.fn();
  const resetReadPercent = vi.fn();
  let store: DisplayStore;

  beforeEach(() => {
    vi.resetAllMocks();
    findPost.mockResolvedValue(POST);
    store = new DisplayStore(
      { findPost, recordOpened } as unknown as Library,
      { findFeedContent: findBody } as unknown as ContentCache,
      new ArticleFetcher({ get }),
      new ArticleCleaner(),
      { saveReadPercent, resetReadPercent } as unknown as PostEditor,
    );
  });

  function shownHtml(): string {
    if (store.content?.kind !== "html") throw new Error("No HTML is shown");
    return store.content.html;
  }

  it.each([
    ["a full post", `<p>${LONG_TEXT}</p>`],
    ["a teaser", "<p>A summary</p>"],
    ["a post that's only a picture", `<img src="https://a.example/comic.png">`],
  ])("keeps showing %s from the feed after fetching its page", async (_description, body) => {
    findBody.mockResolvedValue(body);
    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.open(7, 1);
    expect(store.mode).toBe("embedded");
    expect(shownHtml()).toBeTruthy();
    expect(store.remote).not.toBeNull();
    expect(store.canSwitch).toBe(true);
  });

  it.each([null, "<p> </p>"])("goes straight to the page when the feed has %s", async (body) => {
    findBody.mockResolvedValue(body);
    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.open(7, 1);
    expect(store.mode).toBe("remote");
    expect(store.canSwitch).toBe(false);
    expect(shownHtml()).toContain("The whole story");
    expect(shownHtml()).toContain(`href="https://a.example/more"`);
    expect(shownHtml()).not.toContain("Menu");

    store.show("embedded");
    expect(store.mode).toBe("remote");
  });

  it("shows the feed's version while the page is still being fetched", async () => {
    findBody.mockResolvedValue("<p>A summary</p>");
    const response = Promise.withResolvers<HttpResponse>();
    get.mockReturnValue(response.promise);
    const opening = store.open(7, 1);
    await vi.waitFor(() => expect(store.isFetching).toBe(true));
    expect(store.isLoaded).toBe(true);
    expect(shownHtml()).toContain("A summary");

    response.resolve(respond(ARTICLE_PAGE));
    await opening;
    expect(store.isFetching).toBe(false);
    expect(shownHtml()).toContain("A summary");
  });

  it("switches between versions without fetching again", async () => {
    findBody.mockResolvedValue("<p>A summary</p>");
    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.open(7, 1);
    store.show("remote");
    expect(shownHtml()).toContain("The whole story");
    store.show("embedded");
    expect(shownHtml()).toContain("A summary");
    store.show("remote");
    expect(shownHtml()).toContain("The whole story");
    expect(get).toHaveBeenCalledOnce();
  });

  it.each([
    ["has the same content", ARTICLE_PAGE],
    ["has no article", "<html><body></body></html>"],
  ])("stays on the feed's version when the page %s", async (_description, page) => {
    findBody.mockResolvedValue(new ArticleCleaner().extractArticle(ARTICLE_PAGE, POST.url));
    get.mockResolvedValue(respond(page));
    await store.open(7, 1);
    store.show("remote");
    expect(store.mode).toBe("embedded");
    expect(store.canSwitch).toBe(false);
  });

  it("says why the page can't be fetched, and can go back to the feed's version", async () => {
    findBody.mockResolvedValue("<p>A summary</p>");
    get.mockResolvedValue(respond("", 403));
    await store.open(7, 1);
    expect(store.mode).toBe("embedded");
    store.show("remote");
    expect(store.mode).toBe("remote");
    expect(store.fetchProblem).toBe("The site answered with HTTP 403");

    store.show("embedded");
    expect(shownHtml()).toContain("A summary");
  });

  it("clears the problem when retrying with a longer timeout works", async () => {
    findBody.mockResolvedValue(null);
    get.mockRejectedValueOnce(new Error("The site took too long to answer"));
    await store.open(7, 1);
    expect(store.fetchProblem).toBe("The site took too long to answer");

    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.fetchRemote(60_000);
    expect(get).toHaveBeenLastCalledWith(POST.url, { timeoutMs: 60_000 });
    expect(store.fetchProblem).toBeNull();
    expect(shownHtml()).toContain("The whole story");
  });

  it("shows a PDF found at the post's address", async () => {
    findBody.mockResolvedValue(null);
    get.mockResolvedValue(respond("%PDF-1.4 ..."));
    await store.open(7, 1);
    expect(store.content?.kind).toBe("pdf");
  });

  it("goes straight to a PDF the post links to, and can go back to the feed's version", async () => {
    findPost.mockResolvedValue({ ...POST, url: "https://a.example/Paper.PDF?download=1" });
    findBody.mockResolvedValue("<p>Comments</p>");
    const response = Promise.withResolvers<HttpResponse>();
    get.mockReturnValue(response.promise);
    const opening = store.open(7, 1);
    await vi.waitFor(() => expect(store.isLoaded).toBe(true));
    expect(store.mode).toBe("remote");
    expect(store.content).toBeNull();

    response.resolve(respond("%PDF-1.4 ..."));
    await opening;
    expect(store.content?.kind).toBe("pdf");
    store.show("embedded");
    expect(shownHtml()).toContain("Comments");
  });

  it("switches to a PDF whose address didn't give it away", async () => {
    findBody.mockResolvedValue("<p>Comments</p>");
    get.mockResolvedValue(respond("%PDF-1.4 ..."));
    await store.open(7, 1);
    expect(store.content?.kind).toBe("pdf");
  });

  it("doesn't switch to a PDF after the reader has chosen a version", async () => {
    findBody.mockResolvedValue("<p>Comments</p>");
    const response = Promise.withResolvers<HttpResponse>();
    get.mockReturnValue(response.promise);
    const opening = store.open(7, 1);
    await vi.waitFor(() => expect(store.isLoaded).toBe(true));
    store.show("embedded");
    response.resolve(respond("%PDF-1.4 ..."));
    await opening;
    expect(shownHtml()).toContain("Comments");
  });

  it("falls back to the feed's version when an address that looks like a PDF has nothing", async () => {
    findPost.mockResolvedValue({ ...POST, url: "https://a.example/paper.pdf" });
    findBody.mockResolvedValue("<p>Comments</p>");
    get.mockResolvedValue(respond("<html><body></body></html>"));
    await store.open(7, 1);
    expect(shownHtml()).toContain("Comments");
  });

  it("offers no switch for a post without an address", async () => {
    findPost.mockResolvedValue({ ...POST, url: null });
    findBody.mockResolvedValue("<p>A summary</p>");
    await store.open(7, 1);
    expect(shownHtml()).toContain("A summary");
    expect(store.canSwitch).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  it("records the post as opened once, however often it's asked to open", async () => {
    findBody.mockResolvedValue(`<p>${LONG_TEXT}</p>`);
    await Promise.all([store.open(7, 1), store.open(7, 1)]);
    await store.open(7, 1);
    expect(recordOpened).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("counts reading a teaser as only its share of the whole post", async () => {
    findBody.mockResolvedValue("<p>A summary</p>");
    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.open(7, 1);
    store.recordRead("embedded", 1);
    expect(store.readPercent).toBe(0);
    store.recordRead("remote", 0.5);
    store.recordRead("remote", 0.2);
    expect(store.readPercent).toBe(50);
    await store.saveReadPercent();
    await store.saveReadPercent();
    expect(saveReadPercent).toHaveBeenCalledOnce();
    expect(saveReadPercent).toHaveBeenLastCalledWith(1, 50);
  });

  it("counts reading the feed's version in full when the page adds nothing", async () => {
    findBody.mockResolvedValue(new ArticleCleaner().extractArticle(ARTICLE_PAGE, POST.url));
    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.open(7, 1);
    store.recordRead("embedded", 0.8);
    expect(store.readPercent).toBe(80);
  });

  it("starts over after a reset, saving less than before", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 60 });
    findBody.mockResolvedValue(new ArticleCleaner().extractArticle(ARTICLE_PAGE, POST.url));
    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.open(7, 1);
    store.recordRead("embedded", 1);
    await store.resetReadPercent();
    expect(resetReadPercent).toHaveBeenCalledWith(1);
    expect(store.readPercent).toBe(0);
    store.recordRead("embedded", 0.2);
    await store.saveReadPercent();
    expect(saveReadPercent).toHaveBeenLastCalledWith(1, 20);
  });

  it("doesn't count what a feed says about a PDF as part of it", async () => {
    findBody.mockResolvedValue("<p>Comments</p>");
    get.mockResolvedValue(respond("%PDF-1.4 ..."));
    await store.open(7, 1);
    store.recordRead("embedded", 1);
    expect(store.readPercent).toBe(0);
  });

  it("starts from how much was read before, saving only when that grows", async () => {
    findPost.mockResolvedValue({ ...POST, readPercent: 60 });
    findBody.mockResolvedValue(new ArticleCleaner().extractArticle(ARTICLE_PAGE, POST.url));
    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.open(7, 1);
    store.recordRead("embedded", 0.3);
    await store.saveReadPercent();
    expect(store.readPercent).toBe(60);
    expect(saveReadPercent).not.toHaveBeenCalled();
  });

  it("waits for the page before saving how much was read", async () => {
    findBody.mockResolvedValue("<p>A summary</p>");
    const response = Promise.withResolvers<HttpResponse>();
    get.mockReturnValue(response.promise);
    const opening = store.open(7, 1);
    await vi.waitFor(() => expect(store.isFetching).toBe(true));
    store.recordRead("embedded", 1);
    await store.saveReadPercent();
    expect(saveReadPercent).not.toHaveBeenCalled();
    response.resolve(respond("", 403));
    await opening;
    expect(saveReadPercent).toHaveBeenCalledExactlyOnceWith(1, 100);
  });

  it("records nothing for a post that doesn't exist", async () => {
    findPost.mockResolvedValue(null);
    await store.open(7, 1);
    expect(store.isLoaded).toBe(true);
    expect(recordOpened).not.toHaveBeenCalled();
  });
});
