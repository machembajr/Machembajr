/**
 * "Can I bid?" rules engine.
 *
 * The AI never decides eligibility. It only extracts requirements (with citations), an expert
 * approves them, and this deterministic, unit-tested module compares them with the company
 * profile. Unknowns are never upgraded to "met": they become "unclear" -> "Check manually".
 */
import { roman, tzs } from "@/lib/format";

export const RULES_VERSION = "2026-12-01.1";

export type Kind =
  | "crb_registration" | "experience" | "turnover" | "credit" | "staff" | "equipment"
  | "document" | "bid_security" | "key_date" | "eligibility" | "other";
export type TriState = "yes" | "no" | "not_stated";
export type ItemStatus = "met" | "missing" | "unclear";
export type Verdict = "yes" | "not_yet" | "no";
export type Label = "good_fit" | "needs_partner" | "too_large" | "check_manually";
/** hard = cannot be fixed by the firm soon; capacity = a JV partner could fill; fixable = paperwork */
export type Group = "hard" | "capacity" | "fixable" | "none";

export interface Requirement {
  id: string;
  kind: Kind;
  text_en: string;
  params: Record<string, unknown>;
  mandatory: boolean;
  review_status: string;
}

export interface TenderInput {
  closing_at: string | null;
  estimated_value_tzs: number | null;
  jv_allowed: TriState;
  crb_category_required: string | null;
  crb_class_required: number | null;
}

export interface CompanyInput {
  special_group: string;
  crb: { id: string; category: string; class: number; expiry_date: string | null }[];
  financials: { id: string; year: number; turnover_tzs: number }[];
  credit: { id: string; amount_tzs: number; valid_until: string | null }[];
  projects: { id: string; category: string | null; value_tzs: number | null; end_date: string | null; status: string; role: string }[];
  staff: { id: string; position: string; qualification: string | null; years_experience: number | null }[];
  equipment: { id: string; type: string; quantity: number }[];
  documents: { id: string; document_type_code: string; expiry_date: string | null }[];
}

export interface ClassLimit {
  category: string;
  class: number;
  max_contract_value_tzs: number | null;
}

export interface CheckItem {
  requirement_id: string | null;
  status: ItemStatus;
  reason_code: string;
  group: Group;
  mandatory: boolean;
  evidence_table: string | null;
  evidence_id: string | null;
  explanation_en: string;
  explanation_sw: string;
  partner_could_fill: boolean;
}

export interface CheckResult {
  verdict: Verdict;
  label: Label;
  items: CheckItem[];
  summary: { met: number; missing: number; unclear: number; reasons_en: string[]; reasons_sw: string[] };
}

const APPROVED = new Set(["approved", "edited", "added_by_expert"]);
/** Kinds shown as "to prepare" rather than checked against the profile. */
export const INFO_KINDS: Kind[] = ["bid_security", "key_date"];

const CAT_SW: Record<string, string> = {
  building: "majengo", civil: "ujenzi wa kiraia", electrical: "umeme", mechanical: "mitambo", specialist: "maalum",
};

function num(v: unknown): number | null {
  if (v === null || v === undefined || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) ? n : null;
}
function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() ? v.trim() : null;
}
function includesCI(hay: string | null | undefined, needle: string) {
  return !!hay && hay.toLowerCase().includes(needle.toLowerCase());
}
function addYears(iso: string, years: number) {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCFullYear(d.getUTCFullYear() - years);
  return d.toISOString().slice(0, 10);
}

type Partial_ = Omit<CheckItem, "requirement_id" | "mandatory">;
function item(
  status: ItemStatus, reason_code: string, group: Group, en: string, sw: string,
  evidence?: { table: string; id: string }, partner = false,
): Partial_ {
  return {
    status, reason_code, group,
    evidence_table: evidence?.table ?? null,
    evidence_id: evidence?.id ?? null,
    explanation_en: en, explanation_sw: sw,
    partner_could_fill: partner,
  };
}

export function evaluate(input: {
  tender: TenderInput;
  requirements: Requirement[];
  company: CompanyInput;
  classLimits: ClassLimit[];
  today: string; // YYYY-MM-DD in Dar es Salaam
}): CheckResult {
  const { tender, company, classLimits, today } = input;
  // Documents and registrations must still be valid on the closing date.
  const refDate = tender.closing_at
    ? new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam" }).format(new Date(tender.closing_at))
    : today;
  const jvYes = tender.jv_allowed === "yes";

  const reqs = input.requirements.filter((r) => APPROVED.has(r.review_status) && !INFO_KINDS.includes(r.kind));
  const items: CheckItem[] = [];

  for (const r of reqs) {
    const p = r.params ?? {};
    let res: Partial_;

    switch (r.kind) {
      case "crb_registration": {
        const cat = str(p.category) ?? tender.crb_category_required;
        const maxClass = num(p.max_class) ?? tender.crb_class_required;
        if (!cat || !maxClass) {
          res = item("unclear", "params_missing", "none",
            "The required CRB category or class is not clear. Check the tender.",
            "Kundi au daraja la CRB linalohitajika halijawa wazi. Kagua zabuni.");
          break;
        }
        const regs = company.crb.filter((c) => c.category === cat);
        if (regs.length === 0) {
          res = item("missing", "crb_category_missing", jvYes ? "capacity" : "hard",
            `You are not registered with CRB in the ${cat} category.`,
            `Hujasajiliwa na CRB katika kundi la ${CAT_SW[cat] ?? cat}.`, undefined, jvYes);
          break;
        }
        const best = regs.reduce((a, b) => (a.class <= b.class ? a : b));
        if (best.class > maxClass) {
          res = item("missing", "crb_class_too_low", "hard",
            `Tender needs ${cat} Class ${roman(maxClass)} or higher. You are Class ${roman(best.class)}.`,
            `Zabuni inahitaji Daraja la ${roman(maxClass)} au zaidi (${CAT_SW[cat] ?? cat}). Wewe uko Daraja la ${roman(best.class)}.`,
            { table: "company_crb_registrations", id: best.id });
        } else if (best.expiry_date && best.expiry_date < refDate) {
          res = item("missing", "crb_expires_before_closing", "fixable",
            `Your CRB registration expires (${best.expiry_date}) before the closing date. Renew it.`,
            `Usajili wako wa CRB unaisha (${best.expiry_date}) kabla ya tarehe ya kufunga. Uhuishe.`,
            { table: "company_crb_registrations", id: best.id });
        } else {
          res = item("met", "crb_ok", "none",
            `Registered ${cat} Class ${roman(best.class)} (needs ${roman(maxClass)} or higher).`,
            `Umesajiliwa Daraja la ${roman(best.class)} (${CAT_SW[cat] ?? cat}); linahitajika ${roman(maxClass)} au zaidi.`,
            { table: "company_crb_registrations", id: best.id });
        }
        break;
      }

      case "experience": {
        const minContracts = num(p.min_contracts) ?? 1;
        const minValue = num(p.min_value_tzs);
        const withinYears = num(p.within_years);
        const cat = str(p.category);
        if (company.projects.length === 0) {
          res = item("unclear", "profile_incomplete", "capacity",
            "No past projects in your profile. Add your completed projects to check this.",
            "Hakuna miradi iliyopita kwenye wasifu wako. Ongeza miradi uliyokamilisha ili tukague.", undefined, jvYes);
          break;
        }
        const since = withinYears ? addYears(refDate, withinYears) : null;
        const ok = company.projects.filter((x) =>
          x.status === "completed" && (x.role === "main" || x.role === "jv") &&
          (minValue === null || (x.value_tzs !== null && x.value_tzs >= minValue)) &&
          (since === null || (x.end_date !== null && x.end_date >= since)) &&
          (cat === null || x.category === cat));
        const cond = [
          minValue !== null ? `worth at least ${tzs(minValue)}` : null,
          withinYears ? `in the last ${withinYears} years` : null,
          cat ? `in ${cat}` : null,
        ].filter(Boolean).join(", ");
        const condSw = [
          minValue !== null ? `yenye thamani ya angalau ${tzs(minValue)}` : null,
          withinYears ? `ndani ya miaka ${withinYears} iliyopita` : null,
          cat ? `katika ${CAT_SW[cat] ?? cat}` : null,
        ].filter(Boolean).join(", ");
        if (ok.length >= minContracts) {
          res = item("met", "experience_ok", "none",
            `You have ${ok.length} completed similar contract(s) ${cond} (needs ${minContracts}).`,
            `Una mikataba ${ok.length} inayofanana uliyokamilisha ${condSw} (inahitajika ${minContracts}).`,
            { table: "company_projects", id: ok[0].id });
        } else {
          res = item("missing", "experience_short", "capacity",
            `Needs ${minContracts} similar contract(s) ${cond}. Your profile shows ${ok.length}.`,
            `Inahitajika mikataba ${minContracts} inayofanana ${condSw}. Wasifu wako unaonyesha ${ok.length}.`,
            undefined, jvYes);
        }
        break;
      }

      case "turnover": {
        const min = num(p.min_avg_annual_tzs);
        const years = num(p.years) ?? 3;
        if (min === null) {
          res = item("unclear", "params_missing", "none",
            "The turnover requirement is not clear. Check the tender.",
            "Sharti la mauzo halijawa wazi. Kagua zabuni.");
          break;
        }
        const recent = [...company.financials].sort((a, b) => b.year - a.year).slice(0, years);
        if (recent.length < years) {
          res = item("unclear", "profile_incomplete", "capacity",
            `Needs average turnover over ${years} years. Your profile has ${recent.length} year(s). Add the missing years.`,
            `Inahitaji wastani wa mauzo kwa miaka ${years}. Wasifu wako una mwaka/miaka ${recent.length}. Ongeza miaka inayokosekana.`,
            undefined, jvYes);
          break;
        }
        const avg = recent.reduce((s, x) => s + Number(x.turnover_tzs), 0) / recent.length;
        res = avg >= min
          ? item("met", "turnover_ok", "none",
              `Average turnover ${tzs(avg)} (needs ${tzs(min)}).`,
              `Wastani wa mauzo ${tzs(avg)} (inahitajika ${tzs(min)}).`, { table: "company_financials", id: recent[0].id })
          : item("missing", "turnover_short", "capacity",
              `Average turnover ${tzs(avg)} is below the required ${tzs(min)}.`,
              `Wastani wa mauzo ${tzs(avg)} uko chini ya kiwango kinachohitajika ${tzs(min)}.`, undefined, jvYes);
        break;
      }

      case "credit": {
        const min = num(p.min_amount_tzs);
        if (min === null) {
          res = item("unclear", "params_missing", "none",
            "The credit / liquid assets requirement is not clear. Check the tender.",
            "Sharti la mkopo / mali zinazoweza kutumika halijawa wazi. Kagua zabuni.");
          break;
        }
        const valid = company.credit.filter((c) => !c.valid_until || c.valid_until >= refDate);
        if (valid.length === 0) {
          res = item("unclear", "profile_incomplete", "capacity",
            `Needs access to credit of ${tzs(min)}. No valid credit line in your profile.`,
            `Inahitaji uwezo wa mkopo wa ${tzs(min)}. Hakuna credit line halali kwenye wasifu wako.`, undefined, jvYes);
          break;
        }
        const total = valid.reduce((s, c) => s + Number(c.amount_tzs), 0);
        res = total >= min
          ? item("met", "credit_ok", "none", `Credit available ${tzs(total)} (needs ${tzs(min)}).`,
              `Mkopo uliopo ${tzs(total)} (inahitajika ${tzs(min)}).`, { table: "company_credit_facilities", id: valid[0].id })
          : item("missing", "credit_short", "capacity", `Credit available ${tzs(total)} is below ${tzs(min)}.`,
              `Mkopo uliopo ${tzs(total)} uko chini ya ${tzs(min)}.`, undefined, jvYes);
        break;
      }

      case "staff": {
        const kw = str(p.position_keyword);
        const minCount = num(p.min_count) ?? 1;
        const minYears = num(p.min_years);
        if (!kw) {
          res = item("unclear", "params_missing", "none", "Staff requirement needs manual review.",
            "Sharti la watumishi linahitaji kukaguliwa kwa mkono.");
          break;
        }
        const ok = company.staff.filter((s) =>
          (includesCI(s.position, kw) || includesCI(s.qualification, kw)) &&
          (minYears === null || (s.years_experience !== null && s.years_experience >= minYears)));
        // Job titles vary, so a non-match is "unclear", never "missing".
        res = ok.length >= minCount
          ? item("met", "staff_ok", "none",
              `${ok.length} staff match "${kw}"${minYears ? ` with ${minYears}+ years` : ""} (needs ${minCount}).`,
              `Watumishi ${ok.length} wanalingana na "${kw}"${minYears ? ` wenye uzoefu wa miaka ${minYears}+` : ""} (wanahitajika ${minCount}).`,
              { table: "company_staff", id: ok[0].id })
          : item("unclear", "staff_not_confirmed", "capacity",
              `Could not confirm ${minCount} "${kw}"${minYears ? ` with ${minYears}+ years` : ""} in your staff list. Check manually.`,
              `Hatukuweza kuthibitisha "${kw}" ${minCount}${minYears ? ` wenye uzoefu wa miaka ${minYears}+` : ""} kwenye orodha ya watumishi. Kagua mwenyewe.`,
              undefined, jvYes);
        break;
      }

      case "equipment": {
        const kw = str(p.type_keyword);
        const minQty = num(p.min_quantity) ?? 1;
        if (!kw) {
          res = item("unclear", "params_missing", "none", "Equipment requirement needs manual review.",
            "Sharti la mitambo linahitaji kukaguliwa kwa mkono.");
          break;
        }
        const ok = company.equipment.filter((e) => includesCI(e.type, kw));
        const qty = ok.reduce((s, e) => s + e.quantity, 0);
        res = qty >= minQty
          ? item("met", "equipment_ok", "none", `You list ${qty} × "${kw}" (needs ${minQty}).`,
              `Umeorodhesha "${kw}" ${qty} (inahitajika ${minQty}).`, { table: "company_equipment", id: ok[0].id })
          : item("unclear", "equipment_not_confirmed", "capacity",
              `Could not confirm ${minQty} × "${kw}" in your equipment list. Check manually.`,
              `Hatukuweza kuthibitisha "${kw}" ${minQty} kwenye orodha ya mitambo. Kagua mwenyewe.`, undefined, jvYes);
        break;
      }

      case "document": {
        const code = str(p.document_type_code);
        if (!code) {
          res = item("unclear", "params_missing", "none", `Document needed: "${r.text_en}". Check manually.`,
            `Hati inayohitajika: "${r.text_en}". Kagua mwenyewe.`);
          break;
        }
        const docs = company.documents.filter((d) => d.document_type_code === code);
        const valid = docs.find((d) => !d.expiry_date || d.expiry_date >= refDate);
        if (valid) {
          res = item("met", "document_ok", "none", "Valid document in your vault.", "Hati halali ipo kwenye kabati lako.",
            { table: "company_documents", id: valid.id });
        } else if (docs.length > 0) {
          const latest = docs.reduce((a, b) => ((a.expiry_date ?? "") >= (b.expiry_date ?? "") ? a : b));
          const beforeToday = latest.expiry_date! < today;
          res = item("missing", beforeToday ? "document_expired" : "document_expires_before_closing", "fixable",
            beforeToday ? `Your document expired on ${latest.expiry_date}. Renew it.`
              : `Your document expires on ${latest.expiry_date}, before the closing date. Renew it.`,
            beforeToday ? `Hati yako iliisha muda tarehe ${latest.expiry_date}. Ihuishe.`
              : `Hati yako inaisha muda tarehe ${latest.expiry_date}, kabla ya tarehe ya kufunga. Ihuishe.`,
            { table: "company_documents", id: latest.id });
        } else {
          res = item("missing", "document_missing", "fixable", "Not in your document vault. Upload it.",
            "Haipo kwenye kabati lako la hati. Ipakie.");
        }
        break;
      }

      case "eligibility": {
        if (p.special_group_required === true || p.special_group_required === "true") {
          res = company.special_group !== "none"
            ? item("met", "special_group_ok", "none", "Your company is registered as a special group.",
                "Kampuni yako imesajiliwa kama kundi maalum.")
            : item("missing", "not_special_group", "hard", "This tender is reserved for special groups (women, youth, PWD).",
                "Zabuni hii imetengwa kwa makundi maalum (wanawake, vijana, wenye ulemavu).");
          break;
        }
        res = item("unclear", "not_machine_checkable", "none", `Check manually: ${r.text_en}`, `Kagua mwenyewe: ${r.text_en}`);
        break;
      }

      default:
        res = item("unclear", "not_machine_checkable", "none", `Check manually: ${r.text_en}`, `Kagua mwenyewe: ${r.text_en}`);
    }

    items.push({ requirement_id: r.id, mandatory: r.mandatory, ...res });
  }

  // Tender value vs the company's CRB class limit (only when the value is stated).
  const cat = tender.crb_category_required;
  if (cat && tender.estimated_value_tzs !== null) {
    const regs = company.crb.filter((c) => c.category === cat);
    if (regs.length > 0) {
      const best = regs.reduce((a, b) => (a.class <= b.class ? a : b));
      const limit = classLimits.find((l) => l.category === cat && l.class === best.class);
      let res: Partial_;
      if (!limit) {
        res = item("unclear", "class_limit_unknown", "none",
          `We don't have the contract limit for ${cat} Class ${roman(best.class)}. Check manually.`,
          `Hatuna kikomo cha thamani ya mkataba kwa Daraja la ${roman(best.class)}. Kagua mwenyewe.`);
      } else if (limit.max_contract_value_tzs !== null && tender.estimated_value_tzs > limit.max_contract_value_tzs) {
        res = item("missing", "value_exceeds_class_limit", "hard",
          `Tender value ${tzs(tender.estimated_value_tzs)} is above your Class ${roman(best.class)} limit of ${tzs(limit.max_contract_value_tzs)}.`,
          `Thamani ya zabuni ${tzs(tender.estimated_value_tzs)} iko juu ya kikomo cha Daraja la ${roman(best.class)} (${tzs(limit.max_contract_value_tzs)}).`,
          { table: "company_crb_registrations", id: best.id });
      } else {
        res = item("met", "value_within_class_limit", "none",
          `Tender value ${tzs(tender.estimated_value_tzs)} is within your Class ${roman(best.class)} limit.`,
          `Thamani ya zabuni ${tzs(tender.estimated_value_tzs)} iko ndani ya kikomo cha Daraja la ${roman(best.class)}.`,
          { table: "company_crb_registrations", id: best.id });
      }
      items.push({ requirement_id: null, mandatory: true, ...res });
    }
  }

  // ---- Verdict --------------------------------------------------------------
  const mand = items.filter((i) => i.mandatory);
  const has = (s: ItemStatus, g?: Group) => mand.some((i) => i.status === s && (g === undefined || i.group === g));
  let verdict: Verdict;
  let label: Label;
  const reasons_en: string[] = [];
  const reasons_sw: string[] = [];

  if (reqs.length === 0) {
    verdict = "not_yet"; label = "check_manually";
    reasons_en.push("No expert-approved requirements yet. Read the tender yourself.");
    reasons_sw.push("Bado hakuna masharti yaliyoidhinishwa na mtaalamu. Soma zabuni mwenyewe.");
  } else if (has("missing", "hard")) {
    verdict = "no"; label = "too_large";
    reasons_en.push("A requirement your firm cannot meet right now (see the red items).");
    reasons_sw.push("Kuna sharti ambalo kampuni yako haiwezi kulitimiza kwa sasa (angalia vipengele vyekundu).");
  } else if (has("unclear")) {
    verdict = "not_yet"; label = "check_manually";
    reasons_en.push("Some requirements could not be confirmed. Check them manually.");
    reasons_sw.push("Baadhi ya masharti hayakuweza kuthibitishwa. Yakague mwenyewe.");
  } else if (has("missing", "capacity")) {
    if (tender.jv_allowed === "yes") {
      verdict = "not_yet"; label = "needs_partner";
      reasons_en.push("Gaps in capacity that a joint-venture partner could cover. The tender allows joint ventures.");
      reasons_sw.push("Kuna mapungufu ya uwezo ambayo mbia wa ubia anaweza kujaza. Zabuni inaruhusu ubia.");
    } else if (tender.jv_allowed === "no") {
      verdict = "no"; label = "too_large";
      reasons_en.push("Capacity gaps, and the tender does not allow joint ventures.");
      reasons_sw.push("Kuna mapungufu ya uwezo, na zabuni hairuhusu ubia.");
    } else {
      verdict = "not_yet"; label = "check_manually";
      reasons_en.push("Capacity gaps. The tender does not say whether joint ventures are allowed. Check manually.");
      reasons_sw.push("Kuna mapungufu ya uwezo. Zabuni haisemi kama ubia unaruhusiwa. Kagua mwenyewe.");
    }
  } else if (has("missing", "fixable")) {
    verdict = "not_yet"; label = "good_fit";
    reasons_en.push("Good fit once you fix the missing or expired documents.");
    reasons_sw.push("Inakufaa baada ya kurekebisha hati zinazokosekana au zilizoisha muda.");
  } else {
    verdict = "yes"; label = "good_fit";
    reasons_en.push("All approved requirements appear to be met. Still read the full tender before bidding.");
    reasons_sw.push("Masharti yote yaliyoidhinishwa yanaonekana kutimizwa. Bado soma zabuni yote kabla ya kuomba.");
  }

  return {
    verdict, label, items,
    summary: {
      met: items.filter((i) => i.status === "met").length,
      missing: items.filter((i) => i.status === "missing").length,
      unclear: items.filter((i) => i.status === "unclear").length,
      reasons_en, reasons_sw,
    },
  };
}
