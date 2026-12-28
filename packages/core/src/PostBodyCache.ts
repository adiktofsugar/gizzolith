import { inject, injectable } from "@needle-di/core";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { postBody } from "./cache-schema.ts";
import { Clock } from "./Clock.ts";
import { CacheDatabase } from "./Database.ts";
import type { ParsedPost } from "./FeedParser.ts";

const DEFAULT_LIMIT_CHARACTERS = 200_000_000;

@injectable()
export class PostBodyCache {
  constructor(
    private readonly database = inject(CacheDatabase),
    private readonly clock = inject(Clock),
    private readonly limitCharacters = DEFAULT_LIMIT_CHARACTERS,
  ) {}

  async store(feedUrl: string, posts: ParsedPost[]): Promise<void> {
    const storedAt = this.clock.now();
    const upserts = posts.flatMap(({ guid, html }) => (html === null ? [] : [this.upsert(feedUrl, guid, html, storedAt)]));
    const [firstUpsert, ...otherUpserts] = upserts;
    if (!firstUpsert) return;
    await this.database.orm.batch([firstUpsert, ...otherUpserts]);
  }

  async find(feedUrl: string, guid: string): Promise<string | null> {
    const row = await this.database.orm
      .select({ html: postBody.html })
      .from(postBody)
      .where(and(eq(postBody.feedUrl, feedUrl), eq(postBody.guid, guid)))
      .get();
    return row?.html ?? null;
  }

  /** Drops the oldest bodies until the rest fit within the limit. */
  async evictOldest(): Promise<void> {
    const { orm } = this.database;
    const rowid = sql<number>`rowid`;
    const newestFirst = sql`${desc(postBody.storedAt)}, ${desc(rowid)}`;
    const sizes = orm
      .select({
        rowid: rowid.as("body_rowid"),
        newerTotal: sql<number>`sum(length(${postBody.html})) over (order by ${newestFirst})`.as("newer_total"),
      })
      .from(postBody)
      .as("sizes");
    const overLimit = orm.select({ rowid: sizes.rowid }).from(sizes).where(gt(sizes.newerTotal, this.limitCharacters));
    await orm.delete(postBody).where(inArray(rowid, overLimit));
  }

  private upsert(feedUrl: string, guid: string, html: string, storedAt: number) {
    // Referring to the inserted HTML keeps a long body from being sent twice.
    return this.database.orm
      .insert(postBody)
      .values({ feedUrl, guid, html, storedAt })
      .onConflictDoUpdate({ target: [postBody.feedUrl, postBody.guid], set: { html: sql`excluded.html`, storedAt } });
  }
}
