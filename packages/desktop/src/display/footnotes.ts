export interface Footnote {
  marker: string;
  html: string;
}

const HEADINGS = "h1, h2, h3, h4, h5, h6";
const NOTE_MARKER = /^(\d{1,4}|[a-z]|[ivxlc]+|[*†‡§¶]+)$/i;

function linksIn(element: Element): HTMLAnchorElement[] {
  return [...element.querySelectorAll<HTMLAnchorElement>("a[href]")];
}

function findTarget(article: Element, href: string): Element | null {
  const target = article.ownerDocument.getElementById(href.slice(1));
  return target && article.contains(target) ? target : null;
}

/** Substack puts the note's id on the number beside the text, not on the note itself. */
function findNote(target: Element): Element | null {
  const listedNote = target.closest("li, dd, aside");
  return listedNote ?? target.closest("p, div, td, section, blockquote");
}

function readMarker(reference: Element): string | null {
  const text = reference.textContent.trim();
  const marker = text.replace(/^[[(]|[\])]$/g, "");
  const isRaised = reference.closest("sup") !== null || reference.querySelector("sup") !== null;
  return isRaised || NOTE_MARKER.test(marker) ? marker : null;
}

function copyNote(article: Element, note: Element, noteHref: string): Element {
  const copy = note.cloneNode(true) as Element;
  for (const link of linksIn(copy)) {
    const href = link.getAttribute("href")!;
    const target = href.startsWith("#") ? findTarget(article, href) : null;
    if (!target) continue;
    const candidates = [target, ...linksIn(target)];
    const isBackLink = candidates.some((candidate) => candidate.getAttribute("href") === noteHref);
    if (isBackLink) link.remove();
  }
  // The originals are still on the page, and links must keep finding those.
  for (const element of copy.querySelectorAll("[id]")) element.removeAttribute("id");
  return copy;
}

/** Finds the note that `href` refers to, or null if it leads somewhere else, like a section or back to the text. */
export function findFootnote(article: Element, href: string): Footnote | null {
  const target = findTarget(article, href);
  // Looking the reference up lets this work for a link inside a copied note too.
  const reference = linksIn(article).find((link) => link.getAttribute("href") === href);
  if (!target || !reference || target.closest(HEADINGS)) return null;

  const note = findNote(target);
  if (!note || note.querySelector(HEADINGS)) return null;
  const position = reference.compareDocumentPosition(note);
  const isAfterReference = (position & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;
  const marker = readMarker(reference);
  if (!isAfterReference || marker === null) return null;

  const copy = copyNote(article, note, href);
  const hasContent = copy.textContent.trim() !== "" || copy.querySelector("img, svg, video, audio") !== null;
  return hasContent ? { marker, html: copy.innerHTML } : null;
}
