import { once } from "node:events";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { hc } from "hono/client";
import { afterEach, describe, expect, it } from "vitest";
import type { DevApi } from "../dev-api.ts";
import { DevBackend } from "../DevBackend.ts";
import type { SnapshotFolder } from "../SnapshotFolder.ts";
import { SqliteFile } from "../SqliteFile.ts";
import { decodeUpstream, UPSTREAM_HEADER } from "../upstream-header.ts";

const servers: Server[] = [];

async function serve(listener: RequestListener): Promise<string> {
  const server = createServer(listener);
  servers.push(server);
  server.listen(0);
  await once(server, "listening");
  const { port } = server.address() as AddressInfo;
  return `http://localhost:${port}`;
}

function stop(server: Server): void {
  server.closeAllConnections();
  server.close();
}

afterEach(() => servers.splice(0).forEach(stop));

async function connect() {
  const library = new SqliteFile(":memory:");
  const cache = new SqliteFile(":memory:");
  const backend = new DevBackend(library, cache, {} as SnapshotFolder);
  const address = await serve((request, response) => backend.middleware(request, response, () => response.end("Vite")));
  return { address, api: hc<DevApi>(address).api };
}

describe("fetching a site through the dev server", () => {
  async function relay(url: string, timeoutMs: number) {
    const { api } = await connect();
    return api.fetch.$post({ json: { url, headers: {}, timeoutMs } });
  }

  it("waits as long as the timeout allows", async () => {
    const slowSite = await serve((_request, response) => void setTimeout(() => response.end("Hello"), 300));

    const impatient = await relay(slowSite, 100);
    expect(await impatient.json()).toEqual({ error: "The site took too long to answer" });

    const patient = await relay(slowSite, 5000);
    expect(await patient.text()).toBe("Hello");
  });

  it("passes on the site's status and headers without applying them", async () => {
    const site = await serve((_request, response) => response.writeHead(404, { "x-site": "yes" }).end("Gone"));
    const response = await relay(site, 5000);
    expect(response.status).toBe(200);
    const details = decodeUpstream(response.headers.get(UPSTREAM_HEADER)!);
    expect(details).toMatchObject({ status: 404, headers: { "x-site": "yes" }, finalUrl: `${site}/` });
    expect(await response.text()).toBe("Gone");
  });

  it("hangs up when a site stalls partway through, rather than passing off part of it as whole", async () => {
    const stallingSite = await serve((_request, response) => void response.write("Hel"));
    const response = await relay(stallingSite, 300);
    expect(response.status).toBe(200);
    await expect(response.arrayBuffer()).rejects.toThrow();
  });

  it("gives a reason when none of a site's addresses can be reached", async () => {
    const address = await serve(() => {});
    const closedServer = servers.pop()!;
    stop(closedServer);
    await once(closedServer, "close");

    const response = await relay(address, 5000);
    expect(await response.json()).toEqual({ error: expect.stringContaining("ECONNREFUSED") });
  });
});

describe("the database endpoints", () => {
  it("runs a batch in one transaction and returns each statement's rows", async () => {
    const { api } = await connect();
    const insert = { sql: "INSERT INTO a VALUES (?) RETURNING x", params: [1] };
    const created = await api.library.batch.$post({ json: { statements: [{ sql: "CREATE TABLE a (x)" }, insert] } });
    expect(await created.json()).toEqual([[], [[1]]]);

    const failed = await api.library.batch.$post({ json: { statements: [insert, { sql: "nonsense" }] } });
    expect(await failed.json()).toEqual({ error: expect.stringContaining("syntax error") });

    const rows = await api.library.query.$post({ json: { sql: "SELECT x FROM a" } });
    expect(await rows.json()).toEqual([[1]]);
  });

  it("refuses a request that doesn't fit the API, and leaves other addresses to Vite", async () => {
    const { address, api } = await connect();
    const response = await api.cache.query.$post({ json: { sql: 5 } as never });
    expect(response.status).toBe(400);
    const page = await fetch(`${address}/feeds`);
    expect(await page.text()).toBe("Vite");
  });
});
