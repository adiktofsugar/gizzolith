import { HttpResponse, type Library, type PostBodyCache } from "@feed-reader/core";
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
  let store: DisplayStore;

  beforeEach(() => {
    vi.resetAllMocks();
    findPost.mockResolvedValue(POST);
    store = new DisplayStore(
      { findPost, recordOpened } as unknown as Library,
      { find: findBody } as unknown as PostBodyCache,
      new ArticleFetcher({ get }),
      new ArticleCleaner(),
    );
  });

  function shownHtml(): string {
    if (store.content?.kind !== "html") throw new Error("No HTML is shown");
    return store.content.html;
  }

  it.each([
    ["a full post", `<p>${LONG_TEXT}</p>`],
    ["a post that's only a picture", `<img src="https://a.example/comic.png">`],
  ])("shows %s from the feed without fetching its page", async (_description, body) => {
    findBody.mockResolvedValue(body);
    await store.open(7, 1);
    expect(shownHtml()).toBeTruthy();
    expect(get).not.toHaveBeenCalled();
  });

  it.each([null, `<p><a href="https://a.example/one">Read more</a></p>`])("fetches the article when the feed has %s", async (body) => {
    findBody.mockResolvedValue(body);
    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.open(7, 1);
    expect(shownHtml()).toContain("The whole story");
    expect(shownHtml()).toContain(`href="https://a.example/more"`);
    expect(shownHtml()).not.toContain("Menu");
  });

  it("keeps the feed's version and says why when the page can't be fetched", async () => {
    findBody.mockResolvedValue("<p>A summary</p>");
    get.mockResolvedValue(respond("", 403));
    await store.open(7, 1);
    expect(shownHtml()).toContain("A summary");
    expect(store.fetchProblem).toBe("The site answered with HTTP 403");
  });

  it("clears the problem when retrying with a longer timeout works", async () => {
    findBody.mockResolvedValue(null);
    get.mockRejectedValueOnce(new Error("The site took too long to answer"));
    await store.open(7, 1);
    expect(store.fetchProblem).toBe("The site took too long to answer");

    get.mockResolvedValue(respond(ARTICLE_PAGE));
    await store.loadFullArticle(60_000);
    expect(get).toHaveBeenLastCalledWith(POST.url, { timeoutMs: 60_000 });
    expect(store.fetchProblem).toBeNull();
    expect(shownHtml()).toContain("The whole story");
  });

  it.each(["https://a.example/one", "https://a.example/paper.pdf"])("shows a PDF found at %s", async (url) => {
    findPost.mockResolvedValue({ ...POST, url });
    findBody.mockResolvedValue(url.endsWith(".pdf") ? `<p>${LONG_TEXT}</p>` : null);
    get.mockResolvedValue(respond("%PDF-1.4 ..."));
    await store.open(7, 1);
    expect(store.content?.kind).toBe("pdf");
  });

  it("records the post as opened once, however often it's asked to open", async () => {
    findBody.mockResolvedValue(`<p>${LONG_TEXT}</p>`);
    await Promise.all([store.open(7, 1), store.open(7, 1)]);
    await store.open(7, 1);
    expect(recordOpened).toHaveBeenCalledExactlyOnceWith(1);
  });

  it("records nothing for a post that doesn't exist", async () => {
    findPost.mockResolvedValue(null);
    await store.open(7, 1);
    expect(store.isLoaded).toBe(true);
    expect(recordOpened).not.toHaveBeenCalled();
  });
});
