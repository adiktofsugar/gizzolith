import { describe, expect, it } from "vitest";
import { findWebAddress, looksLikeWebAddress, normalizeFeedAddress } from "../web-address.ts";

describe("normalizeFeedAddress", () => {
  it.each([
    ["blog.example", "https://blog.example/"],
    [" http://blog.example/feed ", "http://blog.example/feed"],
    ["feed://blog.example/rss", "https://blog.example/rss"],
    ["feed:https://blog.example/rss", "https://blog.example/rss"],
  ])("reads %s", (input, expected) => {
    expect(normalizeFeedAddress(input)).toBe(expected);
  });

  it.each(["not a url", "file:///etc/passwd", ""])("rejects %j", (input) => {
    expect(() => normalizeFeedAddress(input)).toThrow("isn't a web address");
  });
});

describe("looksLikeWebAddress", () => {
  it.each([" blog.example ", "blog.example/feed", "http://localhost/feed", "localhost:8080", "feed://a.example/rss"])(
    "accepts %j",
    (input) => expect(looksLikeWebAddress(input)).toBe(true),
  );

  it.each(["woodworking", "Dr. Drang", "what is example.com", "AC/DC", "Wait...", ""])("rejects %j", (input) => {
    expect(looksLikeWebAddress(input)).toBe(false);
  });
});

describe("findWebAddress", () => {
  it.each([
    ["A title\nhttps://a.example/post?x=1&y=2", "https://a.example/post?x=1&y=2"],
    ["Read https://a.example/post.", "https://a.example/post"],
    ["feed://a.example/rss", "feed://a.example/rss"],
    ["a.example", null],
  ])("looks in %j", (text, expected) => {
    expect(findWebAddress(text)).toBe(expected);
  });
});
