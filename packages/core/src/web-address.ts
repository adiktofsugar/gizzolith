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
