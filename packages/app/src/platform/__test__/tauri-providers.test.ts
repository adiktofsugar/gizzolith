import { ContentFiles, HttpFetcher, LibraryDatabase, SharedText } from "@feed-reader/core";
import { Container } from "@needle-di/core";
import { clearMocks, mockIPC } from "@tauri-apps/api/mocks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LinkOpener } from "../LinkOpener.ts";
import { tauriProviders } from "../tauri-providers.ts";

afterEach(() => {
  clearMocks();
  vi.unstubAllGlobals();
});

function connect(answer: (command: string, args: unknown) => unknown): Container {
  mockIPC(answer);
  const container = new Container();
  container.bindAll(...tauriProviders);
  return container;
}

/** Lays out bytes as `frame.rs` does. */
function frame(details: unknown, contents: number[] = []): ArrayBuffer {
  const json = new TextEncoder().encode(JSON.stringify(details));
  const framed = new Uint8Array(4 + json.length + contents.length);
  new DataView(framed.buffer).setUint32(0, json.length, true);
  framed.set(json, 4);
  framed.set(contents, 4 + json.length);
  return framed.buffer;
}

const KEY = { feedUrl: "https://a.example/feed", guid: "é" };

describe("content files", () => {
  it("tells an empty file from a missing one", async () => {
    const answers = [frame(true, [0, 255]), frame(true), frame(false)];
    const files = connect(() => answers.shift()).get(ContentFiles);
    expect(await files.read(KEY, "site.pdf")).toEqual(new Uint8Array([0, 255]));
    expect(await files.read(KEY, "site.pdf")).toEqual(new Uint8Array());
    expect(await files.read(KEY, "site.pdf")).toBeNull();
  });

  it("sends contents as base64", async () => {
    const run = vi.fn();
    await connect(run).get(ContentFiles).write(KEY, "site.pdf", new Uint8Array([0, 255, 128]));
    expect(run).toHaveBeenCalledWith("write_content", { key: KEY, name: "site.pdf", contents: "AP+A" });
  });
});

it("reads a site's answer", async () => {
  const details = { status: 404, headers: { "content-type": "text/plain" }, finalUrl: "https://a.example/é" };
  const http = connect(() => frame(details, [72, 105])).get(HttpFetcher);
  const response = await http.get("https://a.example");
  expect(response).toMatchObject(details);
  expect(response.text()).toBe("Hi");
});

it("turns Rust's plain text failures into errors", async () => {
  const library = connect(() => Promise.reject("no such table: a")).get(LibraryDatabase);
  await expect(library.query({ sql: "SELECT * FROM a" })).rejects.toEqual(new Error("no such table: a"));
});

it("opens saved images as files, and everything else as web addresses", async () => {
  const run = vi.fn();
  const image = { type: "image/png", arrayBuffer: async () => new Uint8Array([1]).buffer };
  vi.stubGlobal("fetch", async () => ({ blob: async () => image }));
  const links = connect(run).get(LinkOpener);

  links.open("blob:http://tauri.localhost/1");
  await vi.waitFor(() => expect(run).toHaveBeenCalledWith("open_image", { mediaType: "image/png", contents: "AQ==" }));
  links.open("https://a.example/image.png");
  await vi.waitFor(() => {
    const opened = expect.objectContaining({ url: "https://a.example/image.png" });
    expect(run).toHaveBeenCalledWith("plugin:opener|open_url", opened);
  });
});

it("reads what other apps share as text, without attachments", async () => {
  const sharedUrls = [
    "https://a.example/feed?x=1",
    "data:text/plain,A%20title%0Ahttps://a.example/post%3Fx=1",
    "content://com.android.chrome/preview.png",
  ];
  const shared = connect(() => sharedUrls).get(SharedText);
  expect(await shared.take()).toEqual(["https://a.example/feed?x=1", "A title\nhttps://a.example/post?x=1"]);
});
