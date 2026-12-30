export function describePostCount(count: number): string {
  return count === 1 ? "1 post" : `${count.toLocaleString()} posts`;
}
