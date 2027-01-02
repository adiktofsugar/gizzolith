export function tidyListName(typed: string): string {
  return typed.trim().replace(/\s+/g, " ");
}
