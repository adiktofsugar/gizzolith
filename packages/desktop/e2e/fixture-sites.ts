import { createServer } from "node:http";

export const FIXTURE_PORT = 5198;
export const FIXTURE_ORIGIN = `http://localhost:${FIXTURE_PORT}`;

function rss(title: string, posts: [title: string, date: string][]): string {
  const items = posts.map(
    ([postTitle, date]) => `<item><title>${postTitle}</title><link>/posts/${encodeURIComponent(postTitle)}</link>
      <pubDate>${new Date(date).toUTCString()}</pubDate><description>Body of ${postTitle}</description></item>`,
  );
  return `<rss version="2.0"><channel><title>${title}</title><link>/</link>${items.join("")}</channel></rss>`;
}

let gardenRequests = 0;

const pages: Record<string, () => string> = {
  "/garden": () => `<html><head><link rel="alternate" type="application/rss+xml" href="/garden/feed"></head></html>`,
  "/garden/feed": () => {
    gardenRequests += 1;
    const posts: [string, string][] = [
      ["Pruning roses", "2026-11-01"],
      ["Compost basics", "2026-11-20"],
    ];
    if (gardenRequests > 1) posts.push(["Winter mulch", "2026-12-10"]);
    return rss("Garden Notes", posts);
  },
  "/kitchen/feed": () => rss("Kitchen Log", [["Slow bread", "2026-11-10"]]),
};

const server = createServer((request, response) => {
  const path = request.url ?? "/";
  if (path === "/reset") {
    gardenRequests = 0;
    response.end();
    return;
  }
  const page = pages[path];
  if (page) {
    response.end(page());
  } else if (path.startsWith("/posts/")) {
    response.setHeader("content-type", "text/html");
    response.end(`<h1>${decodeURIComponent(path.slice("/posts/".length))}</h1>`);
  } else {
    response.writeHead(404).end();
  }
});

if (import.meta.main) server.listen(FIXTURE_PORT);
