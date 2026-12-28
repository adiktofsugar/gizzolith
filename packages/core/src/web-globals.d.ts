// The few web-standard globals core uses. Every target runtime (browsers, webviews, Node) has them.

declare class URL {
  constructor(url: string, base?: string);
  readonly href: string;
  readonly protocol: string;
}

declare class Headers {
  constructor(init?: Record<string, string>);
  get(name: string): string | null;
}

declare class TextDecoder {
  constructor(label?: string);
  decode(input: Uint8Array): string;
}
