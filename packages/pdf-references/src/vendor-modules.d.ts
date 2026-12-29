declare module "*/structured-document-text/src/pack/reader.js" {
  export function openStructuredDocumentTextPack(
    pack: ArrayBuffer | Uint8Array,
    options: { inflate: (bytes: Uint8Array) => Uint8Array },
  ): Promise<{ materialize(): Promise<unknown> }>;
}

declare module "*/structured-document-text/src/pdf/decode.js" {
  /** Header flags, page index, left, bottom, right and top, then the characters' widths. */
  export type TextRun = [number, number, number, number, number, number, ...(number | [number, number])[]];
  /** Left, bottom, right and top. */
  export type PdfRectangle = [number, number, number, number];
  export function parseTextMap(textMap: string | undefined): TextRun[];
  /** One entry per UTF-16 unit, without spaces or the hyphen of a split word. */
  export function buildRunData(runs: TextRun[]): { rect: PdfRectangle; pageIndex: number }[];
}

declare module "*/structured-document-text/src/pdf/constants.js" {
  export const HEADER_LAST_IS_SOFT_HYPHEN: number;
}
