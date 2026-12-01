/**
 * Citation verification: a requirement is only "verified" when its exact quote is found in the
 * text of the cited page. This is the main guard against invented requirements.
 */
export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/­/g, "")
    .replace(/(\p{L})-[ \t]*\n\s*(\p{L})/gu, "$1$2") // words hyphenated across lines
    .replace(/\s+/g, " ")
    .trim();
}

export interface CitationCheck {
  verified: boolean;
  page: number | null;
  note: string | null;
}

/** pages[i] is the text of page i+1. */
export function verifyCitation(pages: string[], page: number | null, quote: string | null): CitationCheck {
  const q = quote ? normalize(quote) : "";
  if (q.length < 8) return { verified: false, page, note: "Quote missing or too short" };
  if (page && page >= 1 && page <= pages.length && normalize(pages[page - 1]).includes(q)) {
    return { verified: true, page, note: null };
  }
  const found = pages.findIndex((p) => normalize(p).includes(q));
  if (found >= 0) {
    return { verified: true, page: found + 1, note: `Page corrected from ${page ?? "none"} to ${found + 1}` };
  }
  return { verified: false, page, note: "Quote not found in the document text" };
}
