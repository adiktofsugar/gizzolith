import { once } from "node:events";
import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { DevBackend } from "../dev-backend.ts";
import type { SnapshotFolder } from "../snapshot-folder.ts";
import type { SqliteFile } from "../sqlite-file.ts";

describe("fetching a site through the dev server", () => {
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

  async function relay(url: string, timeoutMs: number): Promise<Response> {
    const backend = new DevBackend({} as SqliteFile, {} as SqliteFile, {} as SnapshotFolder);
    const address = await serve((request, response) => backend.middleware(request, response, () => response.end()));
    const body = JSON.stringify({ url, headers: {}, timeoutMs });
    return fetch(`${address}/api/fetch`, { method: "POST", body });
  }

  it("waits as long as the timeout allows", async () => {
    const slowSite = await serve((_request, response) => void setTimeout(() => response.end("Hello"), 300));

    const impatient = await relay(slowSite, 100);
    expect(await impatient.json()).toEqual({ error: "The site took too long to answer" });

    const patient = await relay(slowSite, 5000);
    expect(await patient.text()).toBe("Hello");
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
