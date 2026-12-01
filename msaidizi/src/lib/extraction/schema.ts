import { z } from "zod";

export const PROMPT_VERSION = "tender-extract-v1";

export const DOC_TYPE_CODES = [
  "brela_incorporation", "tin_certificate", "tax_clearance", "vat_certificate", "crb_certificate",
  "business_licence", "nssf_compliance", "wcf_compliance", "osha_compliance", "audited_accounts",
  "bank_statement", "credit_line_letter", "completion_certificate", "power_of_attorney",
  "special_group_registration", "staff_cv", "equipment_proof", "other",
] as const;

const crbCategory = z.enum(["building", "civil", "electrical", "mechanical", "specialist"]);

/** Flat parameter object; every key is nullable so the schema works with structured outputs. */
export const ParamsSchema = z.object({
  category: crbCategory.nullable().describe("CRB category, for crb_registration / experience"),
  max_class: z.number().int().nullable().describe("Lowest acceptable CRB class as a number 1-7 (Class I = 1). 'Class V and above' => 5"),
  min_contracts: z.number().int().nullable(),
  min_value_tzs: z.number().nullable().describe("Minimum value of each similar contract, in TZS"),
  within_years: z.number().int().nullable(),
  min_avg_annual_tzs: z.number().nullable().describe("Minimum average annual turnover in TZS"),
  years: z.number().int().nullable().describe("Number of years the turnover average covers"),
  min_amount_tzs: z.number().nullable().describe("Minimum credit / liquid assets in TZS"),
  position_keyword: z.string().nullable().describe("Short job title keyword, e.g. 'civil engineer'"),
  min_count: z.number().int().nullable(),
  min_years: z.number().int().nullable().describe("Minimum years of experience for the staff member"),
  type_keyword: z.string().nullable().describe("Short equipment keyword, e.g. 'grader'"),
  min_quantity: z.number().int().nullable(),
  document_type_code: z.enum(DOC_TYPE_CODES).nullable(),
  special_group_required: z.boolean().nullable(),
  date_local: z.string().nullable().describe("For key_date: 'YYYY-MM-DD HH:MM' East Africa Time, exactly as written"),
  date_kind: z.enum(["closing", "clarification", "site_visit", "pre_bid_meeting", "opening", "other"]).nullable(),
  security_type: z.enum(["guarantee", "declaration", "none"]).nullable(),
  amount_tzs: z.number().nullable().describe("Bid security amount in TZS"),
});

export const RequirementSchema = z.object({
  kind: z.enum([
    "crb_registration", "experience", "turnover", "credit", "staff", "equipment",
    "document", "bid_security", "key_date", "eligibility", "other",
  ]),
  text_en: z.string().describe("Plain-English requirement, short, faithful to the tender"),
  text_sw: z.string().describe("Same requirement in simple Swahili"),
  mandatory: z.boolean(),
  params: ParamsSchema,
  page: z.number().int().describe("1-based page number where the quote appears"),
  clause: z.string().nullable().describe("Clause reference, e.g. 'BDS ITB 19.1' or 'Section III 2.3'"),
  quote: z.string().describe("Exact text copied verbatim from that page (max ~300 characters)"),
  confidence: z.enum(["high", "medium", "low"]),
});

export const FactSchema = z.object({
  field: z.enum([
    "title", "ref_no", "buyer_name", "closing_local", "clarification_deadline_local", "site_visit_local",
    "site_visit_mandatory", "estimated_value_tzs", "jv_allowed", "bid_security_type",
    "bid_security_amount_tzs", "bid_validity_days", "crb_category_required", "crb_class_required",
    "reserved_for_special_groups", "procurement_method",
  ]),
  value: z.string().describe("Value as written; dates as 'YYYY-MM-DD HH:MM'; amounts as plain TZS numbers"),
  page: z.number().int(),
  clause: z.string().nullable(),
  quote: z.string(),
});

export const ExtractionSchema = z.object({
  facts: z.array(FactSchema),
  requirements: z.array(RequirementSchema),
  not_found: z.array(z.string()).describe("Important items you looked for but could not find in the document"),
});

export type Extraction = z.infer<typeof ExtractionSchema>;
export type ExtractedRequirement = z.infer<typeof RequirementSchema>;
export type ExtractedFact = z.infer<typeof FactSchema>;

export const SYSTEM_PROMPT = `You read Tanzanian public works tender documents (PPRA standard bidding documents, NeST notices, newspaper adverts) for small construction firms.

Your only job is to EXTRACT what the document says. A procurement expert reviews everything you return, and a separate program decides eligibility.

Where to look first: the Invitation for Tenders, Instructions to Bidders (ITB), the Bid Data Sheet (BDS, which overrides ITB), Section III Evaluation and Qualification Criteria, and any addendum.

Rules:
1. Never invent. Only return a requirement or fact that is written in the document. If something is not written, leave it out and list it in not_found.
2. Every item needs the 1-based page number and an exact quote copied character-for-character from that page (no paraphrase, no ellipsis inside the quote; keep it under about 300 characters). Page markers look like "=== PAGE 3 ===".
3. Do not convert or guess numbers. Amounts go in TZS only when the document states TZS; otherwise leave the amount null and say so in text_en.
4. If a requirement is ambiguous, still extract it, set confidence "low" and explain in text_en.
5. Use params only for values that are written. Everything else is null.
6. CRB classes: Class I is the highest. "Class V and above" means max_class = 5.
7. One requirement per checkable condition (for example, turnover and experience are separate items). Each required submission document is a "document" item with the closest document_type_code (use "other" if none fits).
8. Do not give advice, opinions on the chance of winning, or prices.
9. text_sw must be simple, clear Swahili for small contractors.`;
