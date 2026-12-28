import { expect, it } from "vitest";
import { ArticleCleaner } from "../ArticleCleaner.ts";

const POST_URL = "https://blog.example/posts/one";

function clean(html: string): HTMLElement {
  const container = document.createElement("div");
  container.innerHTML = new ArticleCleaner().clean(html, POST_URL);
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

it("raises Substack's footnote numbers", () => {
  const cleaned = clean(`<p>Text<a class="footnote-anchor" href="#footnote-1">1</a></p>`);
  expect(cleaned.querySelector("sup > a")?.textContent).toBe("1");
});

it("replaces an embed with a link to it", () => {
  const link = clean(`<iframe src="https://video.example/embed/1"></iframe>`).querySelector("a")!;
  expect(link.href).toBe("https://video.example/embed/1");
  expect(link.textContent).toContain("video.example");
});
