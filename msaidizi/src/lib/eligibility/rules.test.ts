import { describe, expect, it } from "vitest";
import { evaluate, type CompanyInput, type Requirement, type TenderInput, type ClassLimit } from "./rules";

const TODAY = "2026-12-01";
const CLOSING = "2026-12-21T07:00:00Z"; // 10:00 Dar

const limits: ClassLimit[] = [
  { category: "building", class: 5, max_contract_value_tzs: 1_000_000_000 },
  { category: "building", class: 7, max_contract_value_tzs: 200_000_000 },
];

function company(over: Partial<CompanyInput> = {}): CompanyInput {
  return {
    special_group: "none",
    crb: [{ id: "crb1", category: "building", class: 5, expiry_date: "2027-06-01" }],
    financials: [
      { id: "f23", year: 2023, turnover_tzs: 450e6 },
      { id: "f24", year: 2024, turnover_tzs: 520e6 },
      { id: "f25", year: 2025, turnover_tzs: 610e6 },
    ],
    credit: [{ id: "cr1", amount_tzs: 150e6, valid_until: "2027-03-01" }],
    projects: [
      { id: "p1", category: "building", value_tzs: 280e6, end_date: "2024-05-30", status: "completed", role: "main" },
      { id: "p2", category: "civil", value_tzs: 150e6, end_date: "2023-03-15", status: "completed", role: "main" },
    ],
    staff: [{ id: "s1", position: "Civil Engineer", qualification: "BSc", years_experience: 8 }],
    equipment: [{ id: "e1", type: "Concrete mixer", quantity: 2 }],
    documents: [
      { id: "d1", document_type_code: "tax_clearance", expiry_date: "2027-01-01" },
      { id: "d2", document_type_code: "brela_incorporation", expiry_date: null },
    ],
    ...over,
  };
}

function tender(over: Partial<TenderInput> = {}): TenderInput {
  return {
    closing_at: CLOSING,
    estimated_value_tzs: 350e6,
    jv_allowed: "not_stated",
    crb_category_required: "building",
    crb_class_required: 6,
    ...over,
  };
}

let n = 0;
function req(kind: Requirement["kind"], params: Record<string, unknown>, over: Partial<Requirement> = {}): Requirement {
  return { id: `r${++n}`, kind, text_en: kind, params, mandatory: true, review_status: "approved", ...over };
}

const baseReqs = () => [
  req("crb_registration", { category: "building", max_class: 6 }),
  req("experience", { min_contracts: 1, min_value_tzs: 200e6, within_years: 5, category: "building" }),
  req("turnover", { min_avg_annual_tzs: 400e6, years: 3 }),
  req("document", { document_type_code: "tax_clearance" }),
  req("staff", { position_keyword: "civil engineer", min_count: 1, min_years: 5 }),
];

const run = (o: { t?: Partial<TenderInput>; c?: Partial<CompanyInput>; r?: Requirement[] }) =>
  evaluate({ tender: tender(o.t), company: company(o.c), requirements: o.r ?? baseReqs(), classLimits: limits, today: TODAY });

describe("verdict table", () => {
  it("all met -> Yes / Good fit", () => {
    const r = run({});
    expect(r.items.every((i) => i.status === "met")).toBe(true);
    expect([r.verdict, r.label]).toEqual(["yes", "good_fit"]);
  });

  it("no approved requirements -> never Yes; Check manually", () => {
    const r = run({ r: baseReqs().map((x) => ({ ...x, review_status: "ai_draft" })) });
    expect([r.verdict, r.label]).toEqual(["not_yet", "check_manually"]);
  });

  it("only paperwork missing -> Not yet / Good fit", () => {
    const r = run({ c: { documents: [] } });
    expect([r.verdict, r.label]).toEqual(["not_yet", "good_fit"]);
    expect(r.items.find((i) => i.reason_code === "document_missing")).toBeTruthy();
  });

  it("document expiring before closing -> missing (fixable)", () => {
    const r = run({ c: { documents: [{ id: "d1", document_type_code: "tax_clearance", expiry_date: "2026-12-06" }] } });
    const it_ = r.items.find((i) => i.reason_code === "document_expires_before_closing")!;
    expect(it_.status).toBe("missing");
    expect(it_.group).toBe("fixable");
  });

  it("capacity gap + JV allowed -> Not yet / Needs partner", () => {
    const r = run({ t: { jv_allowed: "yes" }, r: [...baseReqs(), req("turnover", { min_avg_annual_tzs: 2e9, years: 3 })] });
    expect([r.verdict, r.label]).toEqual(["not_yet", "needs_partner"]);
    expect(r.items.some((i) => i.partner_could_fill)).toBe(true);
  });

  it("capacity gap + JV not allowed -> No / Too large", () => {
    const r = run({ t: { jv_allowed: "no" }, r: [...baseReqs(), req("turnover", { min_avg_annual_tzs: 2e9 })] });
    expect([r.verdict, r.label]).toEqual(["no", "too_large"]);
  });

  it("capacity gap + JV not stated -> Check manually", () => {
    const r = run({ r: [...baseReqs(), req("turnover", { min_avg_annual_tzs: 2e9 })] });
    expect([r.verdict, r.label]).toEqual(["not_yet", "check_manually"]);
  });

  it("CRB class too low -> No / Too large", () => {
    const r = run({ r: [req("crb_registration", { category: "building", max_class: 4 })] });
    expect([r.verdict, r.label]).toEqual(["no", "too_large"]);
    expect(r.items[0].reason_code).toBe("crb_class_too_low");
  });

  it("tender value above class limit -> No / Too large", () => {
    const r = run({ t: { estimated_value_tzs: 1.5e9 } });
    expect(r.items.find((i) => i.reason_code === "value_exceeds_class_limit")?.status).toBe("missing");
    expect(r.verdict).toBe("no");
  });

  it("value not stated -> no value check item, no invented limit", () => {
    const r = run({ t: { estimated_value_tzs: null } });
    expect(r.items.some((i) => i.reason_code.startsWith("value_"))).toBe(false);
  });

  it("unknown class limit -> unclear, not met", () => {
    const r = run({ c: { crb: [{ id: "c", category: "building", class: 3, expiry_date: null }] } });
    expect(r.items.find((i) => i.reason_code === "class_limit_unknown")?.status).toBe("unclear");
    expect(r.label).toBe("check_manually");
  });

  it("missing CRB category with JV allowed -> partner could fill", () => {
    const r = run({ t: { jv_allowed: "yes", crb_category_required: "civil" }, r: [req("crb_registration", { category: "electrical", max_class: 3 })] });
    expect(r.items[0].reason_code).toBe("crb_category_missing");
    expect(r.label).toBe("needs_partner");
  });

  it("staff not found is unclear, never missing", () => {
    const r = run({ r: [req("staff", { position_keyword: "quantity surveyor" })] });
    expect(r.items[0].status).toBe("unclear");
    expect(r.label).toBe("check_manually");
  });

  it("hard blocker wins over unclear items", () => {
    const r = run({ r: [req("crb_registration", { category: "building", max_class: 3 }), req("other", {})] });
    expect(r.verdict).toBe("no");
  });

  it("unclear wins over fixable gaps", () => {
    const r = run({ c: { documents: [] }, r: [...baseReqs(), req("other", {})] });
    expect(r.label).toBe("check_manually");
  });

  it("non-mandatory gaps do not change the verdict", () => {
    const r = run({ r: [...baseReqs(), req("turnover", { min_avg_annual_tzs: 9e9 }, { mandatory: false })] });
    expect(r.verdict).toBe("yes");
  });

  it("experience outside the time window does not count", () => {
    const r = run({ r: [req("experience", { min_contracts: 1, within_years: 1, category: "building" })] });
    expect(r.items[0].status).toBe("missing");
  });

  it("turnover with fewer years than required is unclear", () => {
    const r = run({ c: { financials: [{ id: "f", year: 2025, turnover_tzs: 9e9 }] }, r: [req("turnover", { min_avg_annual_tzs: 1e6, years: 3 })] });
    expect(r.items[0].status).toBe("unclear");
  });

  it("special-group reserved tender", () => {
    const sg = [req("eligibility", { special_group_required: true })];
    expect(run({ r: sg }).verdict).toBe("no");
    expect(run({ r: sg, c: { special_group: "youth" } }).items[0].status).toBe("met");
  });

  it("bid security and key dates are not scored", () => {
    const r = run({ r: [...baseReqs(), req("bid_security", { type: "declaration" }), req("key_date", {})] });
    expect(r.items.length).toBe(baseReqs().length + 1); // + value-limit item
    expect(r.verdict).toBe("yes");
  });

  it("every item has both English and Swahili text", () => {
    const r = run({ c: { documents: [] }, r: [...baseReqs(), req("other", {})] });
    for (const i of r.items) {
      expect(i.explanation_en.length).toBeGreaterThan(5);
      expect(i.explanation_sw.length).toBeGreaterThan(5);
    }
  });
});
