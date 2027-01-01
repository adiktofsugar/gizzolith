/** The start of a post's text, as shown under its headline. */
export function trimPostOpening(text: string, title: string, maxLength: number): string {
  const postOpening = text.replace(/\s+/g, " ").trim();
  const body = removeTitle(postOpening, title.replace(/\s+/g, " ").trim());
  if (body.length <= maxLength) return body;
  const cut = body.slice(0, maxLength);
  const lastSpace = cut.lastIndexOf(" ");
  const wholeWords = lastSpace === -1 ? cut : cut.slice(0, lastSpace);
  return `${wholeWords}...`;
}

/** Pages often repeat the title above the text. */
function removeTitle(text: string, title: string): string {
  const start = text.slice(0, title.length);
  const rest = text.slice(title.length);
  const isRepeated = start.toLowerCase() === title.toLowerCase();
  // Otherwise "Rain" would be cut from "Rainy days".
  const isWholeWord = !/^[\p{L}\p{N}]/u.test(rest);
  return isRepeated && isWholeWord ? rest.trim() : text;
}
