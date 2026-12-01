import { describe, expect, it } from "vitest";
import { normalize, verifyCitation } from "./citations";

const pages = [
  "SECTION II - BID DATA SHEET\nITB 19.1  The Bidder shall furnish a Bid-Securing\nDeclaration.",
  "ITB 22.1 The deadline for bid submission is: 21 December 2026 at 10:00 hours.",
];

describe("citation verification", () => {
  it("verifies an exact quote on the cited page", () => {
    expect(verifyCitation(pages, 2, "The deadline for bid submission is: 21 December 2026 at 10:00 hours.").verified).toBe(true);
  });
  it("tolerates whitespace, line breaks and curly quotes", () => {
    expect(verifyCitation(pages, 1, "furnish a Bid-Securing Declaration").verified).toBe(true);
    expect(normalize("“Bid”  –\nSecuring")).toBe('"bid" - securing');
  });
  it("corrects the page number when the quote is on another page", () => {
    const r = verifyCitation(pages, 1, "deadline for bid submission");
    expect(r).toMatchObject({ verified: true, page: 2 });
  });
  it("rejects invented quotes", () => {
    expect(verifyCitation(pages, 1, "Bidders must have 10 years of experience").verified).toBe(false);
  });
  it("rejects empty or tiny quotes", () => {
    expect(verifyCitation(pages, 1, "").verified).toBe(false);
    expect(verifyCitation(pages, 1, "ITB").verified).toBe(false);
  });
});
