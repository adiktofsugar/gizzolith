/** Accepts what people paste: bare domains, and the `feed:` links some sites use. */
export function normalizeFeedAddress(input: string): string {
  const withoutFeedScheme = input.trim().replace(/^feed:(\/\/)?(?=https?:)/i, "").replace(/^feed:\/\//i, "https://");
  const hasScheme = /^[a-z][a-z\d+.-]*:\/\//i.test(withoutFeedScheme);
  const candidate = hasScheme ? withoutFeedScheme : `https://${withoutFeedScheme}`;

  let url: URL;
  try {
    url = new URL(candidate);
  } catch {
    throw new Error(`"${input}" isn't a web address`);
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error(`"${input}" isn't a web address`);
  }
  return url.href;
}

export function hasWebScheme(input: string): boolean {
  return /^(https?|feed):/i.test(input.trim());
}

/**
 * Whether it's worth trying as an address before searching for it. A word without a dot or port isn't, though it could
 * name a computer on this network: Windows takes almost 3 seconds to find out that there's none, which would slow down
 * every search for a one-word topic. Those computers can still be reached by typing `http://` first.
 */
export function looksLikeWebAddress(input: string): boolean {
  const text = input.trim();
  if (/\s/.test(text)) return false;
  const hasDomain = /^[^/]*[^/.]\.[^/.]/.test(text);
  const hasPort = /^[^/:]+:\d+(\/|$)/.test(text);
  return hasWebScheme(text) || hasDomain || hasPort;
}

/** Returns null for a link that's missing, malformed, or not to a web page. */
export function resolveWebUrl(link: string | undefined, baseUrl: string): string | null {
  if (!link) return null;
  try {
    const url = new URL(link.trim(), baseUrl);
    const isWebUrl = url.protocol === "http:" || url.protocol === "https:";
    return isWebUrl ? url.href : null;
  } catch {
    return null;
  }
}

/** Finds the first link in text, since many apps share a title along with one. */
export function findWebAddress(text: string): string | null {
  const link = /\b(https?|feed):\/\/[^\s<>"]+/i.exec(text)?.[0];
  const withoutPunctuation = link?.replace(/[.,;:!?']+$/, "");
  return withoutPunctuation ?? null;
}
