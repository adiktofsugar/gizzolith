import { expect, it } from "vitest";
import { FakeHttp } from "../../test-support/FakeHttp.ts";
import { ImageFetcher } from "../ImageFetcher.ts";
import { SiteUnreachableError } from "../site-request.ts";

const URL = "https://a.example/image";
const GIF = new TextEncoder().encode("GIF89a and the rest");

it.each([
  ["what the site says", "<svg></svg>", { "content-type": "image/svg+xml; charset=utf-8" }, "image/svg+xml"],
  ["its contents when the site doesn't say", GIF, {}, "image/gif"],
  ["its contents when the site is vague", GIF, { "content-type": "application/octet-stream" }, "image/gif"],
])("knows an image by %s", async (_description, body, headers, mediaType) => {
  const http = new FakeHttp();
  http.pages.set(URL, { body, headers });
  expect(await new ImageFetcher(http).fetch(URL)).toMatchObject({ mediaType });
});

it("refuses an error page that claims success, and an empty answer", async () => {
  const http = new FakeHttp();
  http.pages.set(URL, { body: "<html>Not found</html>", headers: { "content-type": "text/html" } });
  await expect(new ImageFetcher(http).fetch(URL)).rejects.toThrow("isn't an image");
  http.pages.set(URL, { headers: { "content-type": "image/png" } });
  await expect(new ImageFetcher(http).fetch(URL)).rejects.toThrow("isn't an image");
});

it("tells a site that can't be reached from one that refuses", async () => {
  const http = new FakeHttp();
  await expect(new ImageFetcher(http).fetch(URL)).rejects.not.toBeInstanceOf(SiteUnreachableError);
  http.unreachable.add(URL);
  await expect(new ImageFetcher(http).fetch(URL)).rejects.toBeInstanceOf(SiteUnreachableError);
});
