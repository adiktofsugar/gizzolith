/** A feed in Kagi's Small Web list, with what the feed says about itself. */
export interface SmallWebFeed {
  url: string;
  /** Null if the feed couldn't be read, or has no title. */
  title: string | null;
  description: string | null;
  /** Null when the site is on the same host as the feed, which is most of the time. */
  siteUrl: string | null;
}

// One feed per line, so that Git shows which feeds an update changed.
const LINE_SEPARATOR = "\n";
const FIELD_SEPARATOR = "\t";

export function parseSmallWebList(text: string): SmallWebFeed[] {
  const lines = text.split(LINE_SEPARATOR).filter((line) => line !== "");
  return lines.map((line) => {
    const [url = "", title, description, siteUrl] = line.split(FIELD_SEPARATOR);
    return { url, title: title || null, description: description || null, siteUrl: siteUrl || null };
  });
}

/** The fields can't contain line breaks or tabs. Text from `FeedParser` never does. */
export function formatSmallWebList(feeds: SmallWebFeed[]): string {
  const lines = feeds.map(({ url, title, description, siteUrl }) => {
    const fields = [url, title ?? "", description ?? "", siteUrl ?? ""];
    return fields.join(FIELD_SEPARATOR) + LINE_SEPARATOR;
  });
  return lines.join("");
}
