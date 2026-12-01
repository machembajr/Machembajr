"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireCompany, requireUser } from "@/lib/auth";
import { LISTS, SECTION_LISTS, SECTIONS, nextSection, parseListForm, type Section } from "@/lib/profile";
import { parseTzs, todayDar } from "@/lib/format";
import { evaluate, RULES_VERSION, type CompanyInput, type Requirement, type TenderInput } from "@/lib/eligibility/rules";

function wizardSuffix(fd: FormData) {
  return fd.get("wizard") === "1" ? "&wizard=1" : "";
}

function afterSave(section: Section, fd: FormData, stay = false): never {
  if (fd.get("wizard") === "1" && !stay) {
    const n = nextSection(section);
    redirect(n ? `/app/profile/${n}?wizard=1` : "/app?welcome=1");
  }
  redirect(`/app/profile/${section}?saved=1${wizardSuffix(fd)}`);
}

// ---- Company -----------------------------------------------------------------

export async function createCompany(fd: FormData) {
  const { supabase } = await requireUser();
  const name = String(fd.get("name") ?? "").trim();
  if (name.length < 2) redirect("/app/start?error=name");
  const { error } = await supabase.rpc("create_my_company", {
    p_name: name,
    p_region: String(fd.get("region") ?? "") || null,
    p_referral_source: String(fd.get("referral_source") ?? "") || null,
  });
  if (error) redirect("/app/start?error=failed");
  redirect("/app/profile/basics?wizard=1");
}

export async function updateBasics(fd: FormData) {
  const { supabase, company } = await requireCompany();
  const clean = (k: string) => {
    const v = String(fd.get(k) ?? "").trim();
    return v ? v.slice(0, 200) : null;
  };
  const name = clean("name");
  if (!name || name.length < 2) redirect(`/app/profile/basics?error=name${wizardSuffix(fd)}`);
  const { error } = await supabase
    .from("companies")
    .update({
      name, brela_reg_no: clean("brela_reg_no"), tin: clean("tin"), vat_no: clean("vat_no"),
      region: clean("region"), district: clean("district"), address: clean("address"),
    })
    .eq("id", company.id);
  if (error) redirect(`/app/profile/basics?error=failed${wizardSuffix(fd)}`);
  revalidatePath("/app", "layout");
  afterSave("basics", fd);
}

export async function updateLegal(fd: FormData) {
  const { supabase, company } = await requireCompany();
  const sg = String(fd.get("special_group") ?? "none");
  if (!["none", "women", "youth", "pwd", "elderly"].includes(sg)) redirect("/app/profile/legal?error=failed");
  await supabase.from("companies").update({ special_group: sg }).eq("id", company.id);
  afterSave("legal", fd);
}

// ---- Profile lists -----------------------------------------------------------

function sectionOfList(listKey: string): Section {
  const s = (Object.keys(SECTION_LISTS) as Section[]).find((k) => SECTION_LISTS[k]!.includes(listKey));
  return s ?? "basics";
}

export async function addListRow(fd: FormData) {
  const { supabase, company } = await requireCompany();
  const listKey = String(fd.get("list") ?? "");
  const def = LISTS[listKey];
  if (!def) redirect("/app/profile");
  const section = sectionOfList(listKey);
  const parsed = parseListForm(def, fd, parseTzs);
  if (!parsed.ok) redirect(`/app/profile/${section}?error=field&field=${parsed.field}&list=${listKey}${wizardSuffix(fd)}`);
  const { error } = await supabase.from(def.table).insert({ ...parsed.values, company_id: company.id });
  if (error) redirect(`/app/profile/${section}?error=${error.code === "23505" ? "duplicate" : "failed"}&list=${listKey}${wizardSuffix(fd)}`);
  afterSave(section, fd, true);
}

export async function updateListRow(fd: FormData) {
  const { supabase, company } = await requireCompany();
  const listKey = String(fd.get("list") ?? "");
  const def = LISTS[listKey];
  const id = String(fd.get("id") ?? "");
  if (!def || !id) redirect("/app/profile");
  const section = sectionOfList(listKey);
  const parsed = parseListForm(def, fd, parseTzs);
  if (!parsed.ok) redirect(`/app/profile/${section}?error=field&field=${parsed.field}&list=${listKey}${wizardSuffix(fd)}`);
  const { error } = await supabase.from(def.table).update(parsed.values).eq("id", id).eq("company_id", company.id);
  if (error) redirect(`/app/profile/${section}?error=${error.code === "23505" ? "duplicate" : "failed"}&list=${listKey}${wizardSuffix(fd)}`);
  redirect(`/app/profile/${section}?saved=1${wizardSuffix(fd)}`);
}

export async function deleteListRow(fd: FormData) {
  const { supabase, company } = await requireCompany();
  const def = LISTS[String(fd.get("list") ?? "")];
  const id = String(fd.get("id") ?? "");
  if (!def || !id) redirect("/app/profile");
  await supabase.from(def.table).delete().eq("id", id).eq("company_id", company.id);
  redirect(`/app/profile/${sectionOfList(def.key)}${fd.get("wizard") === "1" ? "?wizard=1" : ""}`);
}

export async function finishWizardStep(fd: FormData) {
  const section = String(fd.get("section") ?? "") as Section;
  if (!SECTIONS.includes(section)) redirect("/app");
  const n = nextSection(section);
  redirect(n ? `/app/profile/${n}?wizard=1` : "/app?welcome=1");
}

// ---- Documents ---------------------------------------------------------------

export async function registerDocument(fd: FormData): Promise<{ ok: boolean; error?: string }> {
  const { supabase, company } = await requireCompany();
  const code = String(fd.get("document_type_code") ?? "");
  const title = String(fd.get("title") ?? "").trim().slice(0, 200);
  const path = String(fd.get("storage_path") ?? "") || null;
  const issue = String(fd.get("issue_date") ?? "") || null;
  const expiry = String(fd.get("expiry_date") ?? "") || null;
  const dateOk = (d: string | null) => d === null || /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (!code || !title || !dateOk(issue) || !dateOk(expiry)) return { ok: false, error: "invalid" };
  if (issue && expiry && expiry < issue) return { ok: false, error: "dates" };
  if (path && !path.startsWith(`${company.id}/`)) return { ok: false, error: "invalid" };
  const { error } = await supabase.from("company_documents").insert({
    company_id: company.id, document_type_code: code, title, storage_path: path, issue_date: issue, expiry_date: expiry,
  });
  if (error) return { ok: false, error: "failed" };
  revalidatePath("/app/documents");
  revalidatePath("/app");
  return { ok: true };
}

/** Edit a document's type, title, dates and (optionally) replace its file. */
export async function updateDocument(fd: FormData): Promise<{ ok: boolean; error?: string }> {
  const { supabase, company } = await requireCompany();
  const id = String(fd.get("id") ?? "");
  const code = String(fd.get("document_type_code") ?? "");
  const title = String(fd.get("title") ?? "").trim().slice(0, 200);
  const newPath = String(fd.get("storage_path") ?? "") || null;
  const issue = String(fd.get("issue_date") ?? "") || null;
  const expiry = String(fd.get("expiry_date") ?? "") || null;
  const dateOk = (d: string | null) => d === null || /^\d{4}-\d{2}-\d{2}$/.test(d);
  if (!id || !code || !title || !dateOk(issue) || !dateOk(expiry)) return { ok: false, error: "invalid" };
  if (issue && expiry && expiry < issue) return { ok: false, error: "dates" };
  if (newPath && !newPath.startsWith(`${company.id}/`)) return { ok: false, error: "invalid" };

  const { data: doc } = await supabase.from("company_documents").select("id,storage_path")
    .eq("id", id).eq("company_id", company.id).maybeSingle();
  if (!doc) return { ok: false, error: "invalid" };

  const { error } = await supabase.from("company_documents").update({
    document_type_code: code, title, issue_date: issue, expiry_date: expiry,
    ...(newPath ? { storage_path: newPath } : {}),
  }).eq("id", doc.id);
  if (error) return { ok: false, error: "failed" };
  // A replaced file is removed only after the row points at the new one.
  if (newPath && doc.storage_path) await supabase.storage.from("company-docs").remove([doc.storage_path]);
  revalidatePath("/app/documents");
  revalidatePath("/app");
  return { ok: true };
}

export async function deleteDocument(fd: FormData) {
  const { supabase, company } = await requireCompany();
  const id = String(fd.get("id") ?? "");
  const { data: doc } = await supabase.from("company_documents").select("id,storage_path").eq("id", id).eq("company_id", company.id).maybeSingle();
  if (doc?.storage_path) await supabase.storage.from("company-docs").remove([doc.storage_path]);
  if (doc) await supabase.from("company_documents").delete().eq("id", doc.id);
  revalidatePath("/app/documents");
  redirect("/app/documents?deleted=1");
}

export async function markNotificationsRead() {
  const { supabase, user } = await requireUser();
  await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", user.id).is("read_at", null);
  revalidatePath("/app");
}

// ---- Can I bid? --------------------------------------------------------------

export async function runCheck(fd: FormData) {
  const { supabase, user, company } = await requireCompany();
  const tenderId = String(fd.get("tender_id") ?? "");

  const [tenderRes, reqRes, crb, fin, credit, projects, staff, equipment, docs, limits] = await Promise.all([
    supabase.from("tenders").select("id,closing_at,estimated_value_tzs,jv_allowed,crb_category_required,crb_class_required,is_sample").eq("id", tenderId).maybeSingle(),
    supabase.from("tender_requirements").select("id,kind,text_en,params,mandatory,review_status").eq("tender_id", tenderId),
    supabase.from("company_crb_registrations").select("id,category,class,expiry_date").eq("company_id", company.id),
    supabase.from("company_financials").select("id,year,turnover_tzs").eq("company_id", company.id),
    supabase.from("company_credit_facilities").select("id,amount_tzs,valid_until").eq("company_id", company.id),
    supabase.from("company_projects").select("id,category,value_tzs,end_date,status,role").eq("company_id", company.id),
    supabase.from("company_staff").select("id,position,qualification,years_experience").eq("company_id", company.id),
    supabase.from("company_equipment").select("id,type,quantity").eq("company_id", company.id),
    supabase.from("company_documents").select("id,document_type_code,expiry_date").eq("company_id", company.id),
    supabase.from("crb_class_limits").select("category,class,max_contract_value_tzs"),
  ]);
  const tender = tenderRes.data;
  if (!tender) redirect("/app/tenders");

  const n = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  const companyInput: CompanyInput = {
    special_group: company.special_group,
    crb: crb.data ?? [],
    financials: (fin.data ?? []).map((f) => ({ ...f, turnover_tzs: Number(f.turnover_tzs) })),
    credit: (credit.data ?? []).map((c) => ({ ...c, amount_tzs: Number(c.amount_tzs) })),
    projects: (projects.data ?? []).map((p) => ({ ...p, value_tzs: n(p.value_tzs) })),
    staff: staff.data ?? [],
    equipment: equipment.data ?? [],
    documents: docs.data ?? [],
  };
  const tenderInput: TenderInput = {
    closing_at: tender.closing_at,
    estimated_value_tzs: n(tender.estimated_value_tzs),
    jv_allowed: tender.jv_allowed,
    crb_category_required: tender.crb_category_required,
    crb_class_required: tender.crb_class_required,
  };
  const result = evaluate({
    tender: tenderInput,
    requirements: (reqRes.data ?? []) as Requirement[],
    company: companyInput,
    classLimits: (limits.data ?? []).map((l) => ({ ...l, max_contract_value_tzs: n(l.max_contract_value_tzs) })),
    today: todayDar(),
  });

  const { data: check, error } = await supabase
    .from("eligibility_checks")
    .insert({
      company_id: company.id, tender_id: tender.id, verdict: result.verdict, label: result.label,
      rules_version: RULES_VERSION, summary: result.summary, created_by: user.id,
      is_sample: company.is_sample || tender.is_sample,
    })
    .select("id")
    .single();
  if (error || !check) redirect(`/app/tenders/${tender.id}?error=check`);

  if (result.items.length) {
    await supabase.from("eligibility_check_items").insert(
      result.items.map((i) => ({
        check_id: check.id, requirement_id: i.requirement_id, status: i.status, reason_code: i.reason_code,
        evidence_table: i.evidence_table, evidence_id: i.evidence_id, explanation_en: i.explanation_en,
        explanation_sw: i.explanation_sw, partner_could_fill: i.partner_could_fill,
      })),
    );
  }
  redirect(`/app/tenders/${tender.id}/check`);
}
