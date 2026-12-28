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
