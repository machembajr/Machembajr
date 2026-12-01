import "server-only";
import { extractText, getDocumentProxy } from "unpdf";

export interface PdfText {
  pages: string[];
  totalChars: number;
  /** true when the PDF has little or no text layer (likely scanned). */
  looksScanned: boolean;
}

export async function readPdfText(bytes: Uint8Array): Promise<PdfText> {
  const pdf = await getDocumentProxy(new Uint8Array(bytes));
  const { text } = await extractText(pdf, { mergePages: false });
  const pages = (Array.isArray(text) ? text : [text]).map((t) => t ?? "");
  const totalChars = pages.reduce((s, p) => s + p.trim().length, 0);
  return { pages, totalChars, looksScanned: totalChars < 200 * Math.max(1, pages.length) * 0.25 };
}
