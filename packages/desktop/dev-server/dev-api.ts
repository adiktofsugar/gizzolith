// The browser takes its client's types from this module, so nothing here may depend on Node.
import type { ContentFileName, ContentKey, ImageFileName, SqlRow, SqlStatement } from "@feed-reader/core";
import { Hono } from "hono";
import { validator } from "hono/validator";
import { z } from "zod";

interface DatabaseService {
  query(statement: SqlStatement): SqlRow[];
  batch(statements: SqlStatement[]): SqlRow[][];
}

interface SnapshotService {
  takeDaily(now: Date): void;
  takeBeforeMigration(fromVersion: number, now: Date): void;
}

interface RelayService {
  fetch(request: RelayRequest): Promise<Response>;
}

interface ContentService {
  read(key: ContentKey, name: ContentFileName): ReadableStream | null;
  write(key: ContentKey, name: ContentFileName, contents: ReadableStream | null): Promise<void>;
  delete(key: ContentKey, name: ContentFileName): void;
}

export interface DevServices {
  content: ContentService;
  library: DatabaseService;
  cache: DatabaseService;
  snapshots: SnapshotService;
  relay: RelayService;
}

const sqlStatement = z.object({
  sql: z.string(),
  params: z.array(z.union([z.string(), z.number(), z.null()])).optional(),
});
const sqlBatch = z.object({ statements: z.array(sqlStatement) });
const migrationStart = z.object({ fromVersion: z.number() });
// Listed here because Node, which loads this for Vite, can't run core itself.
const fixedFileName = z.enum(["feed.html", "site.html", "site.pdf"] satisfies ContentFileName[]);
const imageFileName = z.custom<ImageFileName>((name) => typeof name === "string" && /^image-[0-9a-f]{64}$/.test(name));
const contentFileName = z.union([fixedFileName, imageFileName]);
const contentFile = z.object({ feedUrl: z.string(), guid: z.string(), name: contentFileName });
const relayRequest = z.object({
  url: z.string(),
  headers: z.record(z.string(), z.string()),
  timeoutMs: z.number(),
});

export type RelayRequest = z.infer<typeof relayRequest>;

function jsonBody<Body>(schema: z.ZodType<Body>) {
  return validator("json", (body) => schema.parse(body));
}

const contentFileQuery = validator("query", (query) => contentFile.parse(query));

function databaseRoutes(database: DatabaseService) {
  return new Hono()
    .post("/query", jsonBody(sqlStatement), (context) => {
      const rows = database.query(context.req.valid("json"));
      return context.json(rows);
    })
    .post("/batch", jsonBody(sqlBatch), (context) => {
      const { statements } = context.req.valid("json");
      return context.json(database.batch(statements));
    });
}

function contentRoutes(content: ContentService) {
  return new Hono()
    .get("/", contentFileQuery, (context) => {
      const { name, ...key } = context.req.valid("query");
      const contents = content.read(key, name);
      if (!contents) return context.body(null, 204);
      return context.body(contents, 200, { "content-type": "application/octet-stream" });
    })
    .put("/", contentFileQuery, async (context) => {
      const { name, ...key } = context.req.valid("query");
      await content.write(key, name, context.req.raw.body);
      return context.body(null, 204);
    })
    .delete("/", contentFileQuery, (context) => {
      const { name, ...key } = context.req.valid("query");
      content.delete(key, name);
      return context.body(null, 204);
    });
}

export function createDevApi({ library, cache, content, snapshots, relay }: DevServices) {
  const api = new Hono()
    .basePath("/api")
    .route("/library", databaseRoutes(library))
    .route("/cache", databaseRoutes(cache))
    .route("/content", contentRoutes(content))
    .post("/snapshots/daily", (context) => {
      snapshots.takeDaily(new Date());
      return context.body(null, 204);
    })
    .post("/snapshots/before-migration", jsonBody(migrationStart), (context) => {
      const { fromVersion } = context.req.valid("json");
      snapshots.takeBeforeMigration(fromVersion, new Date());
      return context.body(null, 204);
    })
    .post("/fetch", jsonBody(relayRequest), (context) => relay.fetch(context.req.valid("json")));

  api.onError((error, context) => {
    if (error instanceof z.ZodError) return context.json({ error: z.prettifyError(error) }, 400);
    return context.json({ error: error.message }, 500);
  });
  return api;
}

export type DevApi = ReturnType<typeof createDevApi>;
