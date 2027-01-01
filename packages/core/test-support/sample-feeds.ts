import type { ParsedFeed, ParsedPost } from "../src/FeedParser.ts";

export function samplePost(title: string, details: Partial<ParsedPost> = {}): ParsedPost {
  const url = `https://posts.example/${encodeURIComponent(title)}`;
  return { guid: title, url, title, author: null, publishedAt: null, html: "body", ...details };
}

export function sampleFeed(title: string, posts: ParsedPost[]): ParsedFeed {
  return { title, description: null, siteUrl: "https://site.example/", posts };
}

export function rssDocument(title: string, posts: { title: string; date?: string }[] = []): string {
  const items = posts.map((post) => {
    const date = post.date ? `<pubDate>${new Date(post.date).toUTCString()}</pubDate>` : "";
    return `<item><title>${post.title}</title><guid isPermaLink="false">${post.title}</guid>${date}</item>`;
  });
  return `<?xml version="1.0"?><rss version="2.0"><channel><title>${title}</title>${items.join("")}</channel></rss>`;
}
