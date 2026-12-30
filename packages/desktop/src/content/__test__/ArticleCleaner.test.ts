import { expect, it } from "vitest";
import { ArticleCleaner } from "../ArticleCleaner.ts";
import { findFootnote } from "../../display/footnotes.ts";

const POST_URL = "https://blog.example/posts/one";

function clean(html: string): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = new ArticleCleaner().cleanFeedContent(html, POST_URL);
  return container;
}

it("removes scripts, handlers, site styling and controls", () => {
  const cleaned = clean(
    `<p class="x" style="color:red" onclick="steal()">Hi<script>steal()</script></p>
      <a href="javascript:steal()">link</a><button><svg></svg>Share</button><style>p{}</style>`,
  );
  expect(cleaned.innerHTML).not.toMatch(/steal|class=|style|button|svg|Share/);
  expect(cleaned.textContent).toContain("Hi");
});

it("resolves addresses against the post", () => {
  const cleaned = clean(`<img src="/img/a.png" srcset="/img/b.png 2x"><a href="two">Next</a>`);
  expect(cleaned.querySelector("img")!.outerHTML).toContain(`src="https://blog.example/img/a.png"`);
  expect(cleaned.querySelector("img")!.hasAttribute("srcset")).toBe(false);
  expect(cleaned.querySelector("a")!.getAttribute("href")).toBe("https://blog.example/posts/two");
});

it.each(["#fn:1", `${POST_URL}#fn:1`, `${POST_URL}#fn%3A1`])("keeps the footnote link %s within the page", (href) => {
  const cleaned = clean(`<a href="${href}">1</a><p id="fn:1">Note</p>`);
  expect(cleaned.querySelector("a")!.getAttribute("href")).toBe("#fn:1");
});

const FILLER = "<p>Enough text between the reference and its note to look like a post.</p>";

it.each([
  [
    "Substack",
    `<p>Text<a class="footnote-anchor" id="footnote-anchor-1" href="#footnote-1">1</a></p>${FILLER}
      <div class="footnote" data-component-name="FootnoteToDOM"><a id="footnote-1" href="#footnote-anchor-1"
      class="footnote-number">1</a><div class="footnote-content"><p>The note.</p></div></div>`,
  ],
  [
    "Wikipedia",
    `<p>Text<sup id="cite_ref-1" class="reference"><a href="#cite_note-1">[1]</a></sup></p>${FILLER}
      <ol class="references"><li id="cite_note-1"><span class="mw-cite-backlink"><a href="#cite_ref-1">^</a></span>
      <span class="reference-text">The note.</span></li></ol>`,
  ],
  [
    "Word",
    `<p>Text<a href="#_ftn1" name="_ftnref1">[1]</a> and<a href="#_ftn2" name="_ftnref2">[2]</a></p>${FILLER}
      <p><a href="#_ftnref1" name="_ftn1">[1]</a> The note.</p><p><a href="#_ftnref2" name="_ftn2">[2]</a> Other.</p>`,
  ],
  ["unlinked", `<p>Text<sup>1</sup> and<sup>2</sup></p>${FILLER}<hr><p><sup>1</sup> The note.</p><p><sup>2</sup> Other.</p>`],
  ["a lone plain", `<p>Text<sup><a href="#note">1</a></sup></p>${FILLER}<p id="note">The note.</p>`],
])("keeps %s footnote findable", (_, html) => {
  const cleaned = clean(html);
  document.body.replaceChildren(cleaned);
  const reference = cleaned.querySelector("sup > a")!;
  const note = findFootnote(cleaned, reference.getAttribute("href")!);
  expect(note?.marker).toBe("1");
  expect(note?.html.replace(/<[^>]+>/g, "").trim()).toBe("The note.");
});

it("keeps links to sections working", () => {
  const cleaned = clean(`<p><a href="#later">Skip ahead</a></p>${FILLER}<h2 id="later">Later</h2>${FILLER}`);
  expect(cleaned.querySelector("a")!.getAttribute("href")).toBe("#later");
  expect(cleaned.querySelector("#later")?.textContent).toBe("Later");
});

it("keeps links and emphasis in headings", () => {
  const cleaned = clean(`${FILLER}<h2><a href="/two">A <em>good</em> read</a></h2>${FILLER}`);
  expect(cleaned.querySelector("h2")?.innerHTML).toBe(`<a href="https://blog.example/two">A <em>good</em> read</a>`);
});

it("keeps parts of a feed's post that would be clutter on a web page", () => {
  const cleaned = clean(`<h1>Opening</h1>${FILLER}<div class="sidebar"><p>Share this</p></div><p>3 min read</p>`);
  for (const text of ["Opening", "Share this", "3 min read"]) expect(cleaned.textContent).toContain(text);
});

it("picks the article out of a page, resolving links against its base address", () => {
  const page = `<html><head><base href="/archive/"><title>One</title></head><body><nav><a href="/">Menu</a></nav>
    <article><h1>One</h1>${FILLER.repeat(10)}<p><a href="two">Next</a></p></article></body></html>`;
  const article = new ArticleCleaner().extractArticle(page, POST_URL);
  expect(article).toContain("https://blog.example/archive/two");
  expect(article).not.toContain("Menu");
});

it("replaces an embed with a link to it", () => {
  const link = clean(`<iframe src="https://video.example/embed/1"></iframe>`).querySelector("a")!;
  expect(link.href).toBe("https://video.example/embed/1");
  expect(link.textContent).toContain("video.example");
});

it("keeps the words of neighboring blocks apart in plain text", () => {
  const text = new ArticleCleaner().toText("<h2>Leaves</h2><p>Gather in\n the <b>cor</b>ner<br>of</p><ul><li>one</li><li>two</li></ul>");
  expect(text).toBe("Leaves\nGather in\nthe corner\nof\none\ntwo");
});

const LEAF = "https://a.example/leaf.png?a=1&b=2";

function show(html: string, addresses = new Map<string, string>()): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = new ArticleCleaner().showSavedImages(html, addresses);
  return container;
}

it("lists each image and video still on the web once", () => {
  const image = `<img src="https://a.example/leaf.png?a=1&amp;b=2">`;
  const html = `${image}${image}<video poster="https://a.example/still.jpg"></video><img src="data:image/gif;base64,R0"><img>`;
  expect(new ArticleCleaner().listImages(html)).toEqual([LEAF, "https://a.example/still.jpg"]);
});

it("shows saved images from their files, and leaves the others on the web", () => {
  const html = `<img src="https://a.example/leaf.png?a=1&amp;b=2"><img src="https://a.example/other.png">`;
  const images = show(html, new Map([[LEAF, "blob:leaf"]])).querySelectorAll("img");
  expect([...images].map((image) => image.getAttribute("src"))).toEqual(["blob:leaf", "https://a.example/other.png"]);
});

it("loads no media until it's played", () => {
  const media = show(`<video src="https://a.example/v.mp4" autoplay></video><audio src="https://a.example/a.mp3"></audio>`);
  for (const element of media.children) {
    expect(element.getAttribute("preload")).toBe("none");
    expect(element.hasAttribute("autoplay")).toBe(false);
  }
});

it("drops addresses that would load unseen, but not links or references within the article", () => {
  const shown = show(
    `<table background="https://a.example/1.png"><tr><td>Cell</td></tr></table>
    <svg><image href="https://a.example/2.png"></image><a href="https://a.example/page"><text>Link</text></a>
    <rect fill="url( #blue)" mask="url('https://a.example/3.svg#m')"></rect></svg>`,
  );
  expect(shown.innerHTML).not.toMatch(/[123]\.(png|svg)/);
  expect(shown.querySelector("svg a")!.getAttribute("href")).toBe("https://a.example/page");
  expect(shown.querySelector("rect")!.getAttribute("fill")).toBe("url( #blue)");
});

const CDN = "https://cdn.example/fetch";
const ORIGINAL = "https%3A%2F%2Ffiles.example%2Fleaf.png";

it.each([
  ["the same address", `${CDN}/w_100/${ORIGINAL}`, "blob:leaf", "blob:leaf"],
  ["another size of it", `${CDN}/full/${ORIGINAL}`, "blob:leaf", "blob:leaf"],
  ["something else", "https://a.example/story", "blob:leaf", "https://a.example/story"],
  ["a site's front page", "https://cdn.example/", "blob:leaf", "https://cdn.example/"],
  ["itself as an SVG, which browsers won't open", `${CDN}/full/${ORIGINAL}`, "data:image/svg+xml,", `${CDN}/full/${ORIGINAL}`],
])("handles a saved image that links to %s", (_description, target, address, expected) => {
  const shown = `${CDN}/w_100/${ORIGINAL}`;
  const link = show(`<a href="${target}"><img src="${shown}"></a>`, new Map([[shown, address]])).querySelector("a")!;
  expect(link.getAttribute("href")).toBe(expected);
});

it("leaves the link of an image that isn't saved", () => {
  const link = show(`<a href="${CDN}/full/${ORIGINAL}"><img src="${CDN}/w_100/${ORIGINAL}"></a>`).querySelector("a")!;
  expect(link.getAttribute("href")).toBe(`${CDN}/full/${ORIGINAL}`);
});

it("sanitizes again after showing saved images", () => {
  const shown = show(`<img src="https://a.example/leaf.png" onerror="steal()"><a href="javascript:steal()">Link</a>`);
  expect(shown.innerHTML).not.toContain("steal");
});
