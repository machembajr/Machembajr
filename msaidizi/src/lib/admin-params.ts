import { CRB_CATEGORIES } from "./profile";
import { DOC_TYPE_CODES } from "./extraction/schema";

export const REQ_KINDS = [
  "crb_registration", "experience", "turnover", "credit", "staff", "equipment",
  "document", "bid_security", "key_date", "eligibility", "other",
] as const;
export type ReqKind = (typeof REQ_KINDS)[number];

export type ParamField =
  | { name: string; type: "int" | "money" | "text" | "class" }
  | { name: string; type: "select"; options: readonly string[] }
  | { name: string; type: "bool" };

/** Which structured parameters the rules engine reads for each kind. */
export const PARAM_FIELDS: Record<ReqKind, ParamField[]> = {
  crb_registration: [{ name: "category", type: "select", options: CRB_CATEGORIES }, { name: "max_class", type: "class" }],
  experience: [
    { name: "min_contracts", type: "int" }, { name: "min_value_tzs", type: "money" },
    { name: "within_years", type: "int" }, { name: "category", type: "select", options: CRB_CATEGORIES },
  ],
  turnover: [{ name: "min_avg_annual_tzs", type: "money" }, { name: "years", type: "int" }],
  credit: [{ name: "min_amount_tzs", type: "money" }],
  staff: [{ name: "position_keyword", type: "text" }, { name: "min_count", type: "int" }, { name: "min_years", type: "int" }],
  equipment: [{ name: "type_keyword", type: "text" }, { name: "min_quantity", type: "int" }],
  document: [{ name: "document_type_code", type: "select", options: DOC_TYPE_CODES }],
  eligibility: [{ name: "special_group_required", type: "bool" }],
  bid_security: [{ name: "security_type", type: "select", options: ["guarantee", "declaration", "none"] }, { name: "amount_tzs", type: "money" }],
  key_date: [
    { name: "date_kind", type: "select", options: ["closing", "clarification", "site_visit", "pre_bid_meeting", "opening", "other"] },
    { name: "date_local", type: "text" },
  ],
  other: [],
};

/** Drop nulls and keys the rules engine does not use for this kind. */
export function cleanParams(kind: ReqKind, params: Record<string, unknown>): Record<string, unknown> {
  const allowed = new Set(PARAM_FIELDS[kind].map((f) => f.name));
  return Object.fromEntries(Object.entries(params).filter(([k, v]) => allowed.has(k) && v !== null && v !== undefined && v !== ""));
}

/** "2026-12-21T10:00" or "2026-12-21 10:00" in East Africa Time (UTC+3, no DST) -> ISO UTC */
export function eatToIso(s: string | null | undefined): string | null {
  if (!s) return null;
  const m = String(s).trim().match(/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}:\d{2}))?$/);
  if (!m) return null;
  const d = new Date(`${m[1]}T${m[2] ?? "00:00"}:00+03:00`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** ISO -> "YYYY-MM-DDTHH:MM" in EAT, for datetime-local inputs */
export function isoToEatInput(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(new Date(iso).getTime() + 3 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}

/** Return [before, match, after] around the quote in page text, or null if not found. */
export function locateQuote(page: string, quote: string | null, context = 280): [string, string, string] | null {
  if (!quote) return null;
  const words = quote.trim().split(/\s+/).filter(Boolean).slice(0, 40)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/["“”]/g, '["“”]').replace(/['‘’]/g, "['‘’]"));
  if (!words.length) return null;
  const re = new RegExp(words.join("\\s+"), "i");
  const m = re.exec(page);
  if (!m) return null;
  const start = Math.max(0, m.index - context);
  const end = Math.min(page.length, m.index + m[0].length + context);
  return [(start > 0 ? "…" : "") + page.slice(start, m.index), m[0], page.slice(m.index + m[0].length, end) + (end < page.length ? "…" : "")];
}
