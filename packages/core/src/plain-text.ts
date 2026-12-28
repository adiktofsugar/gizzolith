import { textContent } from "domutils";
import { DrizzleQueryError } from "drizzle-orm";
import { decodeHTML } from "entities";
import { parseDocument } from "htmlparser2";

function collapseWhitespace(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

export function htmlToText(html: string): string {
  const document = parseDocument(html);
  return collapseWhitespace(textContent(document));
}

/** For text that isn't declared as HTML. Tags are kept, since a title may really be about `<b>`. */
export function decodeEntities(text: string): string {
  return collapseWhitespace(decodeHTML(text));
}

export function describeError(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  // Drizzle's own message is the SQL it ran, which means nothing to a reader.
  if (error instanceof DrizzleQueryError && error.cause) return describeError(error.cause);
  // Some errors, such as Node's AggregateError, have no message of their own.
  return error.message || error.name;
}
