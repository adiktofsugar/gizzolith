import { describe, expect, it } from "vitest";
import { decodeBody } from "./decode-body.ts";

function response(text: string, encoding: BufferEncoding, contentType?: string) {
  const headers: Record<string, string> = contentType ? { "content-type": contentType } : {};
  return { status: 200, headers, body: Buffer.from(text, encoding), finalUrl: "https://a.example/" };
}

describe("decodeBody", () => {
  it("honors the encoding named in the XML declaration", () => {
    const text = '<?xml version="1.0" encoding="ISO-8859-1"?><a>caf\u00e9</a>';
    expect(decodeBody(response(text, "latin1"))).toContain("caf\u00e9");
  });

  it("honors the encoding named in the header", () => {
    expect(decodeBody(response("caf\u00e9", "latin1", "text/xml; charset=iso-8859-1"))).toBe("caf\u00e9");
  });

  it("assumes UTF-8 when nothing names an encoding", () => {
    expect(decodeBody(response("<a>caf\u00e9</a>", "utf8", "text/xml"))).toBe("<a>caf\u00e9</a>");
  });
});
