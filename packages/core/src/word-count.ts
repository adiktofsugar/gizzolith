export function findWords(text: string): string[] {
  return text.match(/[\p{L}\p{N}]+/gu) ?? [];
}
