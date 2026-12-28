// The package's main entry imports node:stream, which doesn't exist in browsers.
import { getEncoding } from "encoding-sniffer/sniffer";
import { MIMEType } from "whatwg-mimetype";

export interface HttpResponseDetails {
  status: number;
  /** Header names are lowercase. */
  headers: Record<string, string>;
  /** The URL after redirects. */
  finalUrl: string;
}

export class HttpResponse implements HttpResponseDetails {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly finalUrl: string;

  constructor(
    details: HttpResponseDetails,
    readonly body: Uint8Array,
  ) {
    this.status = details.status;
    this.headers = details.headers;
    this.finalUrl = details.finalUrl;
  }

  assertSuccess(): void {
    const isSuccess = this.status >= 200 && this.status < 300;
    if (!isSuccess) throw new Error(`The site answered with HTTP ${this.status}`);
  }

  /** Decodes the body with the encoding named by the header or the document itself. */
  text(): string {
    const mimeType = MIMEType.parse(this.headers["content-type"] ?? "");
    const encoding = getEncoding(this.body, {
      transportLayerEncodingLabel: mimeType?.parameters.get("charset"),
      defaultEncoding: "utf-8",
    });
    return new TextDecoder(encoding).decode(this.body);
  }
}
