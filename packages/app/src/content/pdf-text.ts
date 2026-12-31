import { PdfFile } from "@feed-reader/reader-engine";

function letBrowserCatchUp(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve));
}

/** Empty for a scan without a text layer. */
export async function readPdfText(contents: Uint8Array): Promise<string> {
  const file = new PdfFile(contents);
  try {
    const pages: string[] = [];
    for (let pageIndex = 0; pageIndex < file.pageCount; pageIndex += 1) {
      const words = file.pageWords(pageIndex);
      pages.push(words.map((word) => word.text).join(" "));
      // A long document would otherwise freeze the page for seconds.
      await letBrowserCatchUp();
    }
    return pages.join("\n");
  } finally {
    file.close();
  }
}
