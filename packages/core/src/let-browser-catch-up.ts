/** Lets the page respond between pieces of long work. */
export function letBrowserCatchUp(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}
