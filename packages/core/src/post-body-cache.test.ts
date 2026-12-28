import { expect, it } from "vitest";
import { FakeClock } from "../test-support/fake-clock.ts";
import { createMigratedDatabases } from "../test-support/migrated-databases.ts";
import { samplePost } from "../test-support/sample-feeds.ts";
import { PostBodyCache } from "./post-body-cache.ts";

it("drops the oldest bodies when over its limit", async () => {
  const { cache: database } = await createMigratedDatabases();
  const clock = new FakeClock();
  const limitCharacters = 10;
  const cache = new PostBodyCache(database, clock, limitCharacters);

  for (const guid of ["first", "second", "third"]) {
    clock.time += 1;
    await cache.store("https://a.example/feed", [samplePost(guid, { html: "12345" })]);
  }
  await cache.evictOldest();

  const kept = await database.query("SELECT guid FROM post_body ORDER BY stored_at");
  expect(kept).toEqual([{ guid: "second" }, { guid: "third" }]);
  expect(await cache.find("https://a.example/feed", "third")).toBe("12345");
  expect(await cache.find("https://a.example/feed", "first")).toBeNull();
});
