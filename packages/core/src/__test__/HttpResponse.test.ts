import { describe, expect, it } from "vitest";
import { HttpResponse } from "../HttpResponse.ts";

function response(text: string, encoding: BufferEncoding, contentType?: string) {
  const headers: Record<string, string> = contentType ? { "content-type": contentType } : {};
  return new HttpResponse({ status: 200, headers, finalUrl: "https://a.example/" }, Buffer.from(text, encoding));
}

describe("HttpResponse.text", () => {
  it("honors the encoding named in the XML declaration", () => {
    const text = '<?xml version="1.0" encoding="ISO-8859-1"?><a>caf\u00e9</a>';
    expect(response(text, "latin1").text()).toContain("caf\u00e9");
  });

  it("honors the encoding named in the header", () => {
    expect(response("caf\u00e9", "latin1", "text/xml; charset=iso-8859-1").text()).toBe("caf\u00e9");
  });

  it("assumes UTF-8 when nothing names an encoding", () => {
    expect(response("<a>caf\u00e9</a>", "utf8", "text/xml").text()).toBe("<a>caf\u00e9</a>");
  });
});
