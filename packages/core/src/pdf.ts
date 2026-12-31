// Separate from index.ts because importing this loads MuPDF, which is 10 MB.
export { type PdfPlace, type PdfReaderStore, PdfReaderStoreFactory } from "./PdfReaderStore.ts";
