import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { ArticleArchive } from "../ArticleArchive.ts";

function respondWith(contentType: string) {
  const headers = { "content-type": contentType };
  return { get: async (url: string) => ({ status: 200, headers, body: new Uint8Array([1]), finalUrl: url }) };
}

describe("what the book engine needs", () => {
  it("names SVGs as such, since it can't always tell from their contents", async () => {
    const archive = new ArticleArchive(respondWith("image/svg+xml; charset=utf-8"));
    const files = unzipSync(await archive.pack(`<img src="https://a.example/chart">`));
    expect(Object.keys(files)).toContain("images/0.svg");
  });

  it("removes the indent from paragraphs that are only a picture", async () => {
    const archive = new ArticleArchive(respondWith("image/png"));
    const html = `<p><img src="https://a.example/a.png"></p><p>Text <img src="https://a.example/a.png"></p>`;
    const page = strFromU8(unzipSync(await archive.pack(html))["index.html"]!);
    expect(page.match(/text-indent: 0/g)).toHaveLength(1);
  });
});

it("packs each image once, and leaves the text of one that can't be downloaded", async () => {
  const requested: string[] = [];
  const http = {
    get: async (url: string) => {
      requested.push(url);
      const status = url.endsWith("missing.png") ? 404 : 200;
      return { status, headers: {}, body: new Uint8Array([1, 2, 3]), finalUrl: url };
    },
  };
  const html = `<img src="https://a.example/a.png"><img src="https://a.example/a.png">
    <img src="https://a.example/missing.png" alt="A chart">`;
  const files = unzipSync(await new ArticleArchive(http).pack(html));

  expect(requested).toHaveLength(2);
  expect(Object.keys(files).sort()).toEqual(["images/0", "index.html"]);
  const page = strFromU8(files["index.html"]!);
  expect(page.match(/src="images\/0"/g)).toHaveLength(2);
  expect(page).toContain("A chart");
  expect(page).not.toContain("missing.png");
});
