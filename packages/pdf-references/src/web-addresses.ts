import type { PageInfo, TextNode } from "../vendor/document-worker/structured-document-text/schema.d.ts";
import { type CharacterPlaces, type LocatedCharacter, locateCharacters, placeCharacters } from "./located-text.ts";
import type { WebLink } from "./references.ts";

/** Whether the worker found the address in the text, rather than in one of the PDF's own links. */
function isReadFromText(node: TextNode): boolean {
  const url = node.target?.url;
  return url !== undefined && (url === node.text || url === `http://${node.text}` || url === `https://${node.text}`);
}

/** In an address, a hyphen at the end of a line is part of it. */
function restoreHyphens(text: string, characters: CharacterPlaces): string {
  const units = text.split("").map((unit, index) => (characters[index]?.isHyphenHidden ? `${unit}-` : unit));
  return units.join("");
}

function areOnSameLine(a: LocatedCharacter, b: LocatedCharacter): boolean {
  const [, bottomOfA, , topOfA] = a.rectangle;
  const [, bottomOfB, , topOfB] = b.rectangle;
  return a.pageIndex === b.pageIndex && bottomOfA < topOfB && bottomOfB < topOfA;
}

type Continuation = { kind: "none" } | { kind: "unclear" } | { kind: "more"; text: string; length: number };

/** The worker ends an address where its line ends. Decides whether what follows on the next line is more of it. */
function findContinuation(node: TextNode, following: TextNode | undefined): Continuation {
  const [whole, period, more] = following?.text.match(/^(\.?)\s+(\S+)/) ?? [];
  if (!following || whole === undefined || period === undefined || more === undefined) return { kind: "none" };
  const characters = locateCharacters(following);
  const firstOfMore = characters[whole.length - more.length];
  const lastBefore = period ? characters[0] : locateCharacters(node).findLast((character) => character !== undefined);
  if (!lastBefore || !firstOfMore || areOnSameLine(lastBefore, firstOfMore)) return { kind: "none" };

  const text = more.replace(/[.,;:)\]>”"]+$/, "");
  const found: Continuation = { kind: "more", text: period + text, length: whole.length - more.length + text.length };
  // A period may also end the sentence, so what follows has to look like more of an address.
  if (period) return /^[^\s./]+[./][^\s]/.test(more) ? found : { kind: "none" };
  if (/^[-/_?=&#%]/.test(text)) return found;
  if (!/[-/_?=&#%]$/.test(node.text)) return { kind: "none" };
  const isPlainWord = /^\p{L}*$/u.test(text);
  return isPlainWord ? { kind: "unclear" } : found;
}

/**
 * Puts addresses that were split between lines back together, changing `nodes`. One that may be incomplete stops being
 * a link, since a missing link is better than a wrong one.
 */
export function repairAddresses(nodes: TextNode[], pages: PageInfo[]): WebLink[] {
  const links: WebLink[] = [];
  for (const [index, node] of nodes.entries()) {
    if (!node.target?.url) continue;
    const placed = placeCharacters(locateCharacters(node), pages);
    if (isReadFromText(node)) {
      const prefix = node.target.url.slice(0, -node.text.length);
      const following = nodes[index + 1];
      const isPlain = following && !following.target && !following.refs;
      // Positions only match the text until it's changed below.
      const continuation = findContinuation(node, isPlain ? following : undefined);
      node.text = restoreHyphens(node.text, locateCharacters(node));
      if (continuation.kind === "unclear") {
        delete node.target;
        continue;
      }
      if (following && continuation.kind === "more") {
        const moved = locateCharacters(following).slice(0, continuation.length);
        placed.push(...placeCharacters(moved, pages));
        node.text += continuation.text;
        following.text = following.text.slice(continuation.length);
      }
      node.target.url = prefix + node.text;
    }
    links.push(...placed.map((place) => ({ url: node.target!.url!, ...place })));
  }
  return links;
}
