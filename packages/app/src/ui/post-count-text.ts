export function describePostCount(count: number, kind?: string): string {
  const noun = count === 1 ? "post" : "posts";
  const description = kind ? `${kind} ${noun}` : noun;
  return `${count.toLocaleString()} ${description}`;
}
