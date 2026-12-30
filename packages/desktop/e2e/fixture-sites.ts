import { createServer } from "node:http";
import { ColoredWordsPdf } from "../../reader-engine/test-support/ColoredWordsPdf.ts";
import { footnotePdf } from "../../reader-engine/test-support/FootnotePdf.ts";

export const FIXTURE_PORT = 5198;
export const FIXTURE_ORIGIN = `http://localhost:${FIXTURE_PORT}`;

function rss(title: string, posts: [title: string, date: string][]): string {
  const items = posts.map(
    ([postTitle, date]) => `<item><title>${postTitle}</title><link>/posts/${encodeURIComponent(postTitle)}</link>
      <pubDate>${new Date(date).toUTCString()}</pubDate><description>Body of ${postTitle}</description></item>`,
  );
  return `<rss version="2.0"><channel><title>${title}</title><link>/</link>${items.join("")}</channel></rss>`;
}

export const LIBRARY_PDF_PAGES = 6;
export const LIBRARY_PDF = new ColoredWordsPdf([54, 318], 240, LIBRARY_PDF_PAGES);

const ANNOTATED_PDF = footnotePdf([
  {
    pieces: [
      { text: "Leaves gather in the corner of the yard.", x: 72, y: 100 },
      { text: "1", x: 312, y: 96, size: 6 },
      { text: "Nobody has moved them since the storm.", x: 72, y: 113 },
      { text: "1", x: 72, y: 697, size: 6 },
      { text: "Mostly oak. See https://trees.example/oak", x: 78, y: 700, size: 8 },
      { text: "for how to tell.", x: 72, y: 710, size: 8 },
    ],
  },
]);

const BOOKS = ["Leaves of the north", "Storms and gardens", "The patient rake"];

/** Cites its references without linking to them. */
const CITING_PDF = footnotePdf([
  {
    pieces: [
      { text: "1 Introduction", x: 72, y: 80, size: 14 },
      { text: "Leaves gather in the corner of the yard, as shown before [1]. Nobody has", x: 72, y: 110 },
      { text: "moved them since the storm, though many have tried to do it [1-3]. The", x: 72, y: 123 },
      { text: "wind brings more of them every day, and the pile keeps growing [2, 3].", x: 72, y: 136 },
      { text: "References", x: 72, y: 180, size: 14 },
      ...BOOKS.map((title, index) => ({
        text: `[${index + 1}] A. Gardener. ${title}. Journal of Yards, 201${index}.`,
        x: 72,
        y: 205 + index * 18,
      })),
    ],
  },
], "Times-Roman");

const LONG_PARAGRAPH = "Leaves gather in the corner of the yard, and nobody has moved them since the storm. ".repeat(20);
const ESSAY = `<p>It begins<sup><a href="#fn:1">1</a></sup> with <a href="/posts/elsewhere">a link</a>.</p>
  <img src="/leaf.svg" alt="A leaf"><a href="/full/dot.gif"><img src="/small/dot.gif" alt="A dot"></a><script>document.title = "Hijacked"</script>
  ${`<p>${LONG_PARAGRAPH}</p>`.repeat(12)}<p id="fn:1">The footnote.</p>`;
const LEAF = `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40"><rect width="40" height="40" fill="green"/></svg>`;
/** One pixel. */
const DOT = Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64");

function essaysFeed(): string {
  const item = (title: string, link: string, html: string) =>
    `<item><title>${title}</title><link>${link}</link><description><![CDATA[${html}]]></description></item>`;
  const items = [
    item("Full essay", "/posts/full", ESSAY),
    item("Teaser", "/essays/teaser", `<p><a href="/essays/teaser">Read more</a></p>`),
    item("Bare link", "/essays/teaser?bare", ""),
    item("Unreliable", "/essays/unreliable", `<p><a href="/essays/unreliable">Read more</a></p>`),
    item("Damaged paper", "/damaged.pdf", "<p>A paper</p>"),
    item("Paper", "/paper.pdf", "<p>A paper</p>"),
    item("Annotated paper", "/annotated.pdf", "<p>A paper</p>"),
    item("Citing paper", "/citing.pdf", "<p>A paper</p>"),
  ];
  return `<rss version="2.0"><channel><title>Essays</title><link>/</link>${items.join("")}</channel></rss>`;
}

let gardenRequests = 0;
let unreliableRequests = 0;
let isOffline = false;
let requestedPaths: string[] = [];

const pages: Record<string, () => string | Uint8Array> = {
  "/essays/feed": essaysFeed,
  "/essays/teaser": () =>
    `<html><head><title>Teaser</title></head><body><nav>Site menu</nav><article><h1>Teaser</h1>
      ${`<p>The rest of the story. ${LONG_PARAGRAPH}</p>`.repeat(5)}</article></body></html>`,
  "/essays/teaser?bare": () => pages["/essays/teaser"]!(),
  "/posts/full": () => `<html><head><title>Full essay</title></head><body><article>${ESSAY}</article></body></html>`,
  "/leaf.svg": () => LEAF,
  "/small/dot.gif": () => DOT,
  "/paper.pdf": () => LIBRARY_PDF.pdf,
  "/annotated.pdf": () => ANNOTATED_PDF,
  "/citing.pdf": () => CITING_PDF,
  "/damaged.pdf": () => LIBRARY_PDF.pdf.subarray(0, LIBRARY_PDF.pdf.length / 2),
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
  "/orchard": () => `<html><head><link rel="alternate" type="application/rss+xml" href="/orchard/feed"></head></html>`,
  "/orchard/feed": () => rss("Orchard Diary", [["Picking pears", "2026-11-05"]]),
  "/kitchen/feed": () => rss("Kitchen Log", [["Slow bread", "2026-11-10"]]),
};

const server = createServer((request, response) => {
  const path = request.url ?? "/";
  if (path === "/reset") {
    gardenRequests = 0;
    unreliableRequests = 0;
    isOffline = false;
    response.end();
    return;
  }
  if (path === "/requested-paths") {
    response.end(JSON.stringify(requestedPaths));
    return;
  }
  if (path === "/go-offline") {
    requestedPaths = [];
    isOffline = true;
    response.end();
    return;
  }
  requestedPaths.push(path);
  if (isOffline) {
    request.socket.destroy();
    return;
  }
  if (path === "/essays/unreliable") {
    // Hangs up the first time, then works.
    unreliableRequests += 1;
    if (unreliableRequests === 1) request.socket.destroy();
    else response.end(pages["/essays/teaser"]!());
    return;
  }
  const page = pages[path];
  if (page) {
    if (path.endsWith(".svg")) response.setHeader("content-type", "image/svg+xml");
    response.end(page());
  } else if (path.startsWith("/posts/")) {
    response.setHeader("content-type", "text/html");
    response.end(`<h1>${decodeURIComponent(path.slice("/posts/".length))}</h1>`);
  } else {
    response.writeHead(404).end();
  }
});

if (import.meta.main) server.listen(FIXTURE_PORT);
