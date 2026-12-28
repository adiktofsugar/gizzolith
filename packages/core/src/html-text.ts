import { textContent } from "domutils";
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
