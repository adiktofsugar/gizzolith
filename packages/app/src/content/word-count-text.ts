// Finding the words is too rough for more digits to mean anything.
const countFormat = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 2 });

/** `count` is zero when no text was found, which doesn't mean there isn't any. */
export function describeWordCount(count: number, { isShort = false } = {}): string {
  if (count === 0) return "Length unknown";
  if (count === 1) return "1 word";
  const isExact = count < 100;
  if (isExact) return `${count} words`;
  const about = isShort ? "~" : "About ";
  return `${about}${countFormat.format(count)} words`;
}
