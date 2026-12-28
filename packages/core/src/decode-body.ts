// The package's main entry imports node:stream, which doesn't exist in browsers.
import { getEncoding } from "encoding-sniffer/sniffer";
import { MIMEType } from "whatwg-mimetype";
import type { HttpResponse } from "./platform.ts";

export function decodeBody(response: HttpResponse): string {
  const mimeType = MIMEType.parse(response.headers["content-type"] ?? "");
  const encoding = getEncoding(response.body, {
    transportLayerEncodingLabel: mimeType?.parameters.get("charset"),
    defaultEncoding: "utf-8",
  });
  return new TextDecoder(encoding).decode(response.body);
}
