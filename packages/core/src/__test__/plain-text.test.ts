import { expect, it } from "vitest";
import { InMemoryDatabase } from "../../test-support/InMemoryDatabase.ts";
import { feed } from "../library-schema.ts";
import { describeError } from "../plain-text.ts";

it("describes a failed query by its cause, not its SQL", async () => {
  const failure = await new InMemoryDatabase().orm.select().from(feed).catch((error: unknown) => error);
  expect(describeError(failure)).toBe("no such table: feed");
});
