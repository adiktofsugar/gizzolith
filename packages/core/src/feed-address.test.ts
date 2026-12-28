import { describe, expect, it } from "vitest";
import { normalizeFeedAddress } from "./feed-address.ts";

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
