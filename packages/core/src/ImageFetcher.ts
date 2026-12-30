import { inject, injectable } from "@needle-di/core";
import { fileTypeFromBuffer } from "file-type";
import { MIMEType } from "whatwg-mimetype";
import type { SavedImage } from "./ContentCache.ts";
import { DEFAULT_FETCH_TIMEOUT_MS, HttpFetcher } from "./HttpFetcher.ts";
import type { HttpResponse } from "./HttpResponse.ts";
import { requestFromSite } from "./site-request.ts";

async function findImageType(response: HttpResponse): Promise<string | null> {
  const declared = MIMEType.parse(response.headers["content-type"] ?? "");
  if (declared?.type === "image") return declared.essence;
  // Some servers give every file the same type, or none.
  const detected = await fileTypeFromBuffer(response.body);
  return detected?.mime.startsWith("image/") ? detected.mime : null;
}

@injectable()
export class ImageFetcher {
  constructor(private readonly http = inject(HttpFetcher)) {}

  async fetch(url: string): Promise<SavedImage> {
    const response = await requestFromSite(this.http, url, DEFAULT_FETCH_TIMEOUT_MS);
    // Sites can answer with an error page and still call it a success.
    const mediaType = response.body.length > 0 ? await findImageType(response) : null;
    if (!mediaType) throw new Error("The site's answer isn't an image");
    return { mediaType, contents: response.body };
  }
}
