/** Company profile sections: one config drives the forms, the server actions and completeness. */

export const CRB_CATEGORIES = ["building", "civil", "electrical", "mechanical", "specialist"] as const;
export const SPECIAL_GROUPS = ["none", "women", "youth", "pwd", "elderly"] as const;
export const REGIONS = [
  "Dar es Salaam", "Pwani", "Morogoro", "Tanga", "Dodoma", "Arusha", "Kilimanjaro", "Mwanza", "Mbeya",
  "Iringa", "Lindi", "Mtwara", "Ruvuma", "Njombe", "Singida", "Tabora", "Shinyanga", "Simiyu", "Geita",
  "Kagera", "Mara", "Manyara", "Kigoma", "Katavi", "Rukwa", "Songwe", "Zanzibar", "Other",
] as const;

export type FieldType = "text" | "int" | "money" | "date" | "select" | "class" | "year";
export interface FieldDef {
  name: string;
  type: FieldType;
  required?: boolean;
  options?: readonly string[];
  /** translation group for select options: options.<optionSet>.<value> */
  optionSet?: string;
}

export interface ListDef {
  key: string;
  table: string;
  fields: FieldDef[];
  order: { column: string; ascending: boolean };
  /** field used as the row title */
  titleField: string;
}

export const LISTS: Record<string, ListDef> = {
  crb: {
    key: "crb",
    table: "company_crb_registrations",
    titleField: "category",
    order: { column: "class", ascending: true },
    fields: [
      { name: "category", type: "select", required: true, options: CRB_CATEGORIES, optionSet: "crbCategory" },
      { name: "class", type: "class", required: true },
      { name: "reg_no", type: "text" },
      { name: "expiry_date", type: "date" },
    ],
  },
  projects: {
    key: "projects",
    table: "company_projects",
    titleField: "name",
    order: { column: "end_date", ascending: false },
    fields: [
      { name: "name", type: "text", required: true },
      { name: "client", type: "text" },
      { name: "category", type: "select", options: CRB_CATEGORIES, optionSet: "crbCategory" },
      { name: "value_tzs", type: "money" },
      { name: "status", type: "select", required: true, options: ["completed", "ongoing"], optionSet: "projectStatus" },
      { name: "role", type: "select", required: true, options: ["main", "sub", "jv"], optionSet: "projectRole" },
      { name: "start_date", type: "date" },
      { name: "end_date", type: "date" },
      { name: "remaining_value_tzs", type: "money" },
    ],
  },
  staff: {
    key: "staff",
    table: "company_staff",
    titleField: "name",
    order: { column: "years_experience", ascending: false },
    fields: [
      { name: "name", type: "text", required: true },
      { name: "position", type: "text", required: true },
      { name: "qualification", type: "text" },
      { name: "years_experience", type: "int" },
      { name: "professional_body", type: "text" },
      { name: "reg_no", type: "text" },
    ],
  },
  equipment: {
    key: "equipment",
    table: "company_equipment",
    titleField: "type",
    order: { column: "type", ascending: true },
    fields: [
      { name: "type", type: "text", required: true },
      { name: "quantity", type: "int", required: true },
      { name: "capacity", type: "text" },
      { name: "ownership", type: "select", required: true, options: ["owned", "leased"], optionSet: "ownership" },
    ],
  },
  financials: {
    key: "financials",
    table: "company_financials",
    titleField: "year",
    order: { column: "year", ascending: false },
    fields: [
      { name: "year", type: "year", required: true },
      { name: "turnover_tzs", type: "money", required: true },
    ],
  },
  credit: {
    key: "credit",
    table: "company_credit_facilities",
    titleField: "bank",
    order: { column: "valid_until", ascending: false },
    fields: [
      { name: "bank", type: "text", required: true },
      { name: "amount_tzs", type: "money", required: true },
      { name: "valid_until", type: "date" },
    ],
  },
};

export const SECTIONS = ["basics", "crb", "legal", "projects", "staff", "equipment", "finances"] as const;
export type Section = (typeof SECTIONS)[number];

export const SECTION_LISTS: Partial<Record<Section, string[]>> = {
  crb: ["crb"],
  projects: ["projects"],
  staff: ["staff"],
  equipment: ["equipment"],
  finances: ["financials", "credit"],
};

export function nextSection(s: Section): Section | null {
  const i = SECTIONS.indexOf(s);
  return i >= 0 && i < SECTIONS.length - 1 ? SECTIONS[i + 1] : null;
}

export type ParseResult = { ok: true; values: Record<string, string | number | null> } | { ok: false; field: string };

/** Parse a FormData submission for a list, using only whitelisted fields. */
export function parseListForm(def: ListDef, fd: FormData, parseMoney: (v: FormDataEntryValue | null) => number | null): ParseResult {
  const values: Record<string, string | number | null> = {};
  for (const f of def.fields) {
    const raw = fd.get(f.name);
    const s = raw === null ? "" : String(raw).trim();
    let v: string | number | null = null;
    if (s !== "") {
      switch (f.type) {
        case "int":
        case "year":
        case "class": {
          const n = Number(s);
          if (!Number.isInteger(n)) return { ok: false, field: f.name };
          if (f.type === "class" && (n < 1 || n > 7)) return { ok: false, field: f.name };
          if (f.type === "year" && (n < 1990 || n > 2100)) return { ok: false, field: f.name };
          if (f.type === "int" && n < 0) return { ok: false, field: f.name };
          v = n;
          break;
        }
        case "money": {
          const n = parseMoney(s);
          if (n === null || Number.isNaN(n) || n < 0) return { ok: false, field: f.name };
          v = n;
          break;
        }
        case "date":
          if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return { ok: false, field: f.name };
          v = s;
          break;
        case "select":
          if (!f.options?.includes(s)) return { ok: false, field: f.name };
          v = s;
          break;
        default:
          v = s.slice(0, 300);
      }
    }
    if (f.required && v === null) return { ok: false, field: f.name };
    values[f.name] = v;
  }
  return { ok: true, values };
}
