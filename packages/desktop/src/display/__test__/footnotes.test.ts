import { afterEach, expect, it } from "vitest";
import { findFootnote } from "../footnotes.ts";

function show(html: string): HTMLElement {
  const article = document.createElement("article");
  article.innerHTML = html;
  document.body.append(article);
  return article;
}

afterEach(() => document.body.replaceChildren());

const MARKDOWN = `<p>Text<sup id="fnref:1"><a href="#fn:1">1</a></sup> more<sup id="fnref:2"><a href="#fn:2">2</a></sup></p>
  <ol><li id="fn:1"><p>First, <em>see</em> <a href="#fn:2">the next</a>.<a href="#fnref:1">↩</a></p></li>
  <li id="fn:2"><p id="inner">Second.<a href="#fnref:2">↩</a></p></li></ol>`;

it("finds a Markdown note, without its link back or ids", () => {
  const article = show(MARKDOWN);
  expect(findFootnote(article, "#fn:1")).toEqual({
    marker: "1",
    html: `<p>First, <em>see</em> <a href="#fn:2">the next</a>.</p>`,
  });
  expect(findFootnote(article, "#fn:2")?.html).toBe("<p>Second.</p>");
});

it("finds a Substack note, whose id is on its number", () => {
  const article = show(`<p>Text<sup><a id="footnote-anchor-1" href="#footnote-1">1</a></sup></p>
    <div><a id="footnote-1" href="#footnote-anchor-1">1</a><div><p>One.</p><p>Two.</p></div></div>
    <div><a id="footnote-2" href="#footnote-anchor-2">2</a><div><p>Other.</p></div></div>`);
  expect(findFootnote(article, "#footnote-1")).toEqual({ marker: "1", html: "<div><p>One.</p><p>Two.</p></div>" });
});

it("drops the brackets around a marker", () => {
  const article = show(`<p>Text <a href="#n">[12]</a></p><p id="n">Note</p>`);
  expect(findFootnote(article, "#n")?.marker).toBe("12");
});

it.each([
  ["a link back to the text", MARKDOWN, "#fnref:1"],
  ["a numbered section", `<p><a href="#s">1</a></p><h2 id="s">One</h2>`, "#s"],
  ["a named place", `<p><a href="#s">Skip ahead</a></p><p id="s">Here</p>`, "#s"],
  ["a missing target", `<p><a href="#s">1</a></p>`, "#s"],
  ["a target in the same block", `<div><a href="#s">1</a> and <span id="s">there</span></div>`, "#s"],
])("ignores %s", (_, html, href) => {
  expect(findFootnote(show(html), href)).toBeNull();
});
