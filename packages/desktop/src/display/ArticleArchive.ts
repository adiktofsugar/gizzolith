import { HTTP_FETCHER, type HttpResponse } from "@feed-reader/core";
import { inject, injectable } from "@needle-di/core";
import { strToU8, type Zippable, zipSync } from "fflate";

/** Packs an article and its images into the kind of zip the book engine opens. */
@injectable()
export class ArticleArchive {
  constructor(private readonly http = inject(HTTP_FETCHER)) {}

  /** `html` must already be cleaned, so its addresses are absolute. */
  async pack(html: string): Promise<Uint8Array> {
    const document = new DOMParser().parseFromString(html, "text/html");
    const images = [...document.querySelectorAll("img[src]")];
    const addresses = new Set(images.map((image) => image.getAttribute("src")!));
    const files: Zippable = {};
    const names = new Map<string, string>();

    const addImage = async (address: string, index: number) => {
      const response = await this.download(address);
      if (!response) return;
      // The engine recognizes other formats by their contents, but many SVGs only by name.
      const isSvg = response.headers["content-type"]?.startsWith("image/svg") ?? false;
      const name = isSvg ? `images/${index}.svg` : `images/${index}`;
      names.set(address, name);
      // Images are already compressed.
      files[name] = [response.body, { level: 0 }];
    };
    await Promise.all([...addresses].map(addImage));

    for (const image of images) {
      const name = names.get(image.getAttribute("src")!);
      if (name) image.setAttribute("src", name);
      else image.replaceWith(image.getAttribute("alt") ?? "");
    }
    this.unindentPictures(document);
    const page = `<!DOCTYPE html><html><head><meta charset="utf-8"></head>${document.body.outerHTML}</html>`;
    files["index.html"] = strToU8(page);
    return zipSync(files);
  }

  /** The engine sizes an image to the full column, so a paragraph's indent would push it off the page. */
  private unindentPictures(document: Document): void {
    for (const paragraph of document.querySelectorAll("p")) {
      const isPicture = paragraph.querySelector("img") !== null && paragraph.textContent?.trim() === "";
      if (isPicture) paragraph.style.textIndent = "0";
    }
  }

  /** An article is still worth reading without one of its images. */
  private async download(address: string): Promise<HttpResponse | null> {
    try {
      const response = await this.http.get(address);
      const isSuccess = response.status >= 200 && response.status < 300;
      return isSuccess ? response : null;
    } catch {
      return null;
    }
  }
}
