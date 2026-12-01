"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireStaff } from "@/lib/auth";
import { parseTzs } from "@/lib/format";
import { CRB_CATEGORIES } from "@/lib/profile";
import { readPdfText } from "@/lib/extraction/pdf";
import { verifyCitation } from "@/lib/extraction/citations";
import { extractWithClaude, ExtractionError, MODEL } from "@/lib/extraction/claude";
import { PROMPT_VERSION, type ExtractedFact } from "@/lib/extraction/schema";
import { PARAM_FIELDS, REQ_KINDS, cleanParams, eatToIso, type ReqKind } from "@/lib/admin-params";

const TRI = ["yes", "no", "not_stated"];
const str = (fd: FormData, k: string, max = 300) => {
  const v = String(fd.get(k) ?? "").trim();
  return v ? v.slice(0, max) : null;
};
const intOrNull = (v: string | null) => (v !== null && /^\d+$/.test(v) ? Number(v) : null);
const oneOf = <T extends string>(v: string | null, opts: readonly T[], dflt: T): T => (v && (opts as readonly string[]).includes(v) ? (v as T) : dflt);

function tenderFields(fd: FormData) {
  const money = (k: string) => {
    const n = parseTzs(str(fd, k));
    return n === null || Number.isNaN(n) ? null : n;
  };
  const cls = intOrNull(str(fd, "crb_class_required"));
  const catRaw = str(fd, "crb_category_required");
  const cat = catRaw && (CRB_CATEGORIES as readonly string[]).includes(catRaw) ? catRaw : null;
  return {
    title: str(fd, "title", 300) ?? "Untitled tender",
    ref_no: str(fd, "ref_no"),
    buyer_id: str(fd, "buyer_id"),
    sector: str(fd, "sector"),
    region: str(fd, "region"),
    procurement_method: str(fd, "procurement_method"),
    works_category: cat,
    crb_category_required: cat,
    crb_class_required: cls && cls >= 1 && cls <= 7 ? cls : null,
    estimated_value_tzs: money("estimated_value_tzs"),
    jv_allowed: oneOf(str(fd, "jv_allowed"), TRI, "not_stated"),
    reserved_for_special_groups: oneOf(str(fd, "reserved_for_special_groups"), TRI, "not_stated"),
    site_visit_mandatory: oneOf(str(fd, "site_visit_mandatory"), TRI, "not_stated"),
    bid_security_type: oneOf(str(fd, "bid_security_type"), ["guarantee", "declaration", "none", "not_stated"], "not_stated"),
    bid_security_amount_tzs: money("bid_security_amount_tzs"),
    bid_validity_days: intOrNull(str(fd, "bid_validity_days")),
    closing_at: eatToIso(str(fd, "closing_at")),
    clarification_deadline: eatToIso(str(fd, "clarification_deadline")),
    site_visit_at: eatToIso(str(fd, "site_visit_at")),
    published_on_source_at: str(fd, "published_on_source_at"),
    source: oneOf(str(fd, "source"), ["nest", "newspaper", "buyer_site", "other"], "other"),
    source_url: (() => {
      const u = str(fd, "source_url", 500);
      return u && /^https?:\/\//i.test(u) ? u : null;
    })(),
  };
}

export async function createTender(fd: FormData) {
  const { supabase, user } = await requireStaff();
  const { data, error } = await supabase.from("tenders").insert({ ...tenderFields(fd), created_by: user.id, status: "draft" }).select("id").single();
  if (error || !data) redirect("/admin/tenders/new?error=1");
  redirect(`/admin/tenders/${data.id}?created=1`);
}

export async function updateTender(fd: FormData) {
  const { supabase } = await requireStaff();
  const id = String(fd.get("id"));
  const { error } = await supabase.from("tenders").update(tenderFields(fd)).eq("id", id);
  redirect(`/admin/tenders/${id}?${error ? "error=save" : "saved=1"}`);
}

// ---- Files -------------------------------------------------------------------

export async function registerTenderFile(fd: FormData): Promise<{ ok: boolean; pages?: number; scanned?: boolean; error?: string }> {
  const { supabase, user } = await requireStaff();
  const tenderId = String(fd.get("tender_id"));
  const path = String(fd.get("storage_path") ?? "");
  if (!path.startsWith(`${tenderId}/`)) return { ok: false, error: "invalid path" };

  const { data: blob, error: dlErr } = await supabase.storage.from("tender-docs").download(path);
  if (dlErr || !blob) return { ok: false, error: "download failed" };
  let text;
  try {
    text = await readPdfText(new Uint8Array(await blob.arrayBuffer()));
  } catch {
    return { ok: false, error: "Could not read this PDF" };
  }

  const { data: last } = await supabase.from("tender_files").select("version").eq("tender_id", tenderId).order("version", { ascending: false }).limit(1).maybeSingle();
  const { data: tender } = await supabase.from("tenders").select("is_sample,status").eq("id", tenderId).single();
  const isAddendum = fd.get("is_addendum") === "on" || fd.get("is_addendum") === "true";
  const { data: file, error } = await supabase.from("tender_files").insert({
    tender_id: tenderId, storage_path: path, file_name: String(fd.get("file_name") ?? "").slice(0, 200) || null,
    version: (last?.version ?? 0) + 1, is_addendum: isAddendum, page_count: text.pages.length,
    uploaded_by: user.id, is_sample: tender?.is_sample ?? false,
  }).select("id").single();
  if (error || !file) return { ok: false, error: "save failed" };

  const rows = text.pages.map((p, i) => ({ tender_file_id: file.id, page_no: i + 1, text: p }));
  for (let i = 0; i < rows.length; i += 200) {
    await supabase.from("tender_pages").insert(rows.slice(i, i + 200));
  }
  if (isAddendum && tender && ["published", "closed"].includes(tender.status)) {
    // Addendum on a live tender: take it back to review so requirements are re-checked.
    await supabase.from("tenders").update({ status: "needs_review", requirements_changed_at: new Date().toISOString() }).eq("id", tenderId);
  }
  revalidatePath(`/admin/tenders/${tenderId}`);
  return { ok: true, pages: text.pages.length, scanned: text.looksScanned };
}

// ---- AI extraction ------------------------------------------------------------

const FACT_COLUMNS: Record<ExtractedFact["field"], (v: string) => [string, unknown] | null> = {
  title: (v) => ["title", v.slice(0, 300)],
  ref_no: (v) => ["ref_no", v.slice(0, 120)],
  buyer_name: () => null, // buyers are picked by the expert from the buyers list
  procurement_method: (v) => ["procurement_method", v.slice(0, 120)],
  closing_local: (v) => (eatToIso(v) ? ["closing_at", eatToIso(v)] : null),
  clarification_deadline_local: (v) => (eatToIso(v) ? ["clarification_deadline", eatToIso(v)] : null),
  site_visit_local: (v) => (eatToIso(v) ? ["site_visit_at", eatToIso(v)] : null),
  site_visit_mandatory: (v) => (TRI.includes(v) ? ["site_visit_mandatory", v] : null),
  estimated_value_tzs: (v) => { const n = parseTzs(v); return n !== null && !Number.isNaN(n) ? ["estimated_value_tzs", n] : null; },
  jv_allowed: (v) => (TRI.includes(v) ? ["jv_allowed", v] : null),
  reserved_for_special_groups: (v) => (TRI.includes(v) ? ["reserved_for_special_groups", v] : null),
  bid_security_type: (v) => (["guarantee", "declaration", "none"].includes(v) ? ["bid_security_type", v] : null),
  bid_security_amount_tzs: (v) => { const n = parseTzs(v); return n !== null && !Number.isNaN(n) ? ["bid_security_amount_tzs", n] : null; },
  bid_validity_days: (v) => (/^\d+$/.test(v) ? ["bid_validity_days", Number(v)] : null),
  crb_category_required: (v) => ((CRB_CATEGORIES as readonly string[]).includes(v) ? ["crb_category_required", v] : null),
  crb_class_required: (v) => (/^[1-7]$/.test(v) ? ["crb_class_required", Number(v)] : null),
};

export async function runExtraction(fd: FormData) {
  const { supabase, user } = await requireStaff();
  const tenderId = String(fd.get("tender_id"));
  const fileId = String(fd.get("file_id"));
  const [{ data: tender }, { data: file }, { data: pageRows }] = await Promise.all([
    supabase.from("tenders").select("id,title,status,is_sample").eq("id", tenderId).single(),
    supabase.from("tender_files").select("id,storage_path,page_count").eq("id", fileId).eq("tender_id", tenderId).single(),
    supabase.from("tender_pages").select("page_no,text").eq("tender_file_id", fileId).order("page_no"),
  ]);
  if (!tender || !file) redirect(`/admin/tenders/${tenderId}?error=extract&msg=${encodeURIComponent("File not found")}`);
  const pages = (pageRows ?? []).map((p) => p.text);
  const chars = pages.reduce((s, p) => s + p.trim().length, 0);
  const scanned = chars < 50 * Math.max(1, pages.length);

  // Runs cut off by a platform timeout never finish: mark them failed so the tender is not stuck.
  const staleBefore = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  await supabase.from("extraction_runs").update({ status: "failed", error: "Timed out", finished_at: new Date().toISOString() })
    .eq("tender_id", tenderId).eq("status", "running").lt("started_at", staleBefore);

  const { data: run } = await supabase.from("extraction_runs").insert({
    tender_id: tenderId, tender_file_ids: [fileId], model: MODEL, prompt_version: PROMPT_VERSION,
    input_mode: scanned ? "pdf" : "text", status: "running", started_by: user.id,
  }).select("id").single();
  if (tender.status === "draft") await supabase.from("tenders").update({ status: "extracting" }).eq("id", tenderId);

  let message: string | null = null;
  try {
    let pdfBase64: string | null = null;
    if (scanned) {
      const { data: blob } = await supabase.storage.from("tender-docs").download(file.storage_path);
      if (!blob) throw new ExtractionError("Could not download the PDF.");
      pdfBase64 = Buffer.from(await blob.arrayBuffer()).toString("base64");
    }
    const result = await extractWithClaude({ pages, pdfBase64, tenderTitle: tender.title });

    const facts = result.data.facts.map((f) => ({ ...f, ...verifyCitation(pages, f.page, f.quote) }));
    const reqRows = result.data.requirements.map((r) => {
      const c = verifyCitation(pages, r.page, r.quote);
      return {
        tender_id: tenderId, extraction_run_id: run!.id, kind: r.kind, text_en: r.text_en, text_sw: r.text_sw,
        params: cleanParams(r.kind as ReqKind, r.params as Record<string, unknown>), mandatory: r.mandatory,
        source_file_id: fileId, source_page: c.page, source_clause: r.clause, source_quote: r.quote,
        citation_verified: c.verified, confidence: c.verified ? r.confidence : "low",
        reviewer_note: c.note, review_status: "ai_draft", is_sample: tender.is_sample,
      };
    });
    // Re-running replaces this file's earlier unreviewed AI drafts; anything the expert reviewed stays.
    await supabase.from("tender_requirements").delete()
      .eq("tender_id", tenderId).eq("source_file_id", fileId).eq("review_status", "ai_draft");
    if (reqRows.length) {
      const { error } = await supabase.from("tender_requirements").insert(reqRows);
      if (error) throw new ExtractionError("Could not save requirements: " + error.message);
    }
    await supabase.from("extraction_runs").update({
      status: "succeeded", finished_at: new Date().toISOString(), tokens_in: result.usage.input, tokens_out: result.usage.output,
      input_mode: result.mode, raw_output: { facts, not_found: result.data.not_found, requirement_count: reqRows.length },
    }).eq("id", run!.id);
    await supabase.from("tenders").update({ status: "needs_review" }).eq("id", tenderId).in("status", ["draft", "extracting"]);
  } catch (e) {
    message = e instanceof ExtractionError ? e.message : "Unexpected error during extraction.";
    await supabase.from("extraction_runs").update({ status: "failed", error: message, finished_at: new Date().toISOString() }).eq("id", run!.id);
    await supabase.from("tenders").update({ status: "draft" }).eq("id", tenderId).eq("status", "extracting");
  }
  redirect(`/admin/tenders/${tenderId}?${message ? `error=extract&msg=${encodeURIComponent(message)}` : "extracted=1"}#review`);
}

export async function applyFacts(fd: FormData) {
  const { supabase } = await requireStaff();
  const tenderId = String(fd.get("tender_id"));
  const runId = String(fd.get("run_id"));
  const { data: run } = await supabase.from("extraction_runs").select("raw_output").eq("id", runId).eq("tender_id", tenderId).single();
  const facts = ((run?.raw_output as { facts?: (ExtractedFact & { verified: boolean })[] })?.facts ?? []).filter((f) => f.verified);
  const update: Record<string, unknown> = {};
  for (const f of facts) {
    const mapped = FACT_COLUMNS[f.field]?.(String(f.value).trim());
    if (mapped) update[mapped[0]] = mapped[1];
  }
  if (update.crb_category_required) update.works_category = update.crb_category_required;
  if (Object.keys(update).length) await supabase.from("tenders").update(update).eq("id", tenderId);
  redirect(`/admin/tenders/${tenderId}?applied=${Object.keys(update).length}`);
}

// ---- Review ------------------------------------------------------------------

async function markChangedIfLive(supabase: Awaited<ReturnType<typeof requireStaff>>["supabase"], tenderId: string) {
  await supabase.from("tenders").update({ requirements_changed_at: new Date().toISOString() }).eq("id", tenderId).in("status", ["published", "closed"]);
}

export async function reviewRequirement(fd: FormData) {
  const { supabase, user } = await requireStaff();
  const id = String(fd.get("id"));
  const decision = String(fd.get("decision"));
  const tenderId = String(fd.get("tender_id"));
  if (!["approved", "rejected"].includes(decision)) redirect(`/admin/tenders/${tenderId}`);
  await supabase.from("tender_requirements").update({
    review_status: decision, reviewed_by: user.id, reviewed_at: new Date().toISOString(),
  }).eq("id", id);
  await markChangedIfLive(supabase, tenderId);
  redirect(`/admin/tenders/${tenderId}#req-${id}`);
}

/** Approve, in one click, the AI drafts whose quote was found on the cited page and that the AI marked high confidence. */
export async function approveVerified(fd: FormData) {
  const { supabase, user } = await requireStaff();
  const tenderId = String(fd.get("tender_id"));
  const { data } = await supabase.from("tender_requirements")
    .update({ review_status: "approved", reviewed_by: user.id, reviewed_at: new Date().toISOString() })
    .eq("tender_id", tenderId).eq("review_status", "ai_draft").eq("citation_verified", true).eq("confidence", "high")
    .select("id");
  await markChangedIfLive(supabase, tenderId);
  redirect(`/admin/tenders/${tenderId}?bulk=${data?.length ?? 0}#review`);
}

function requirementFromForm(fd: FormData) {
  const kind = oneOf(str(fd, "kind"), REQ_KINDS, "other");
  const params: Record<string, unknown> = {};
  for (const f of PARAM_FIELDS[kind]) {
    const v = str(fd, `p_${f.name}`);
    if (v === null) continue;
    if (f.type === "int" || f.type === "class") { if (/^\d+$/.test(v)) params[f.name] = Number(v); }
    else if (f.type === "money") { const n = parseTzs(v); if (n !== null && !Number.isNaN(n)) params[f.name] = n; }
    else if (f.type === "bool") params[f.name] = v === "true";
    else if (f.type === "select") { if (f.options.includes(v)) params[f.name] = v; }
    else params[f.name] = v.slice(0, 100);
  }
  return {
    kind,
    text_en: str(fd, "text_en", 1000) ?? "",
    text_sw: str(fd, "text_sw", 1000),
    mandatory: fd.get("mandatory") === "on",
    params,
    source_file_id: str(fd, "source_file_id"),
    source_page: intOrNull(str(fd, "source_page")),
    source_clause: str(fd, "source_clause", 120),
    source_quote: str(fd, "source_quote", 1200),
  };
}

async function checkCitation(supabase: Awaited<ReturnType<typeof requireStaff>>["supabase"], fileId: string | null, page: number | null, quote: string | null) {
  if (!fileId) return { verified: false, page, note: "No source file" };
  const { data } = await supabase.from("tender_pages").select("page_no,text").eq("tender_file_id", fileId).order("page_no");
  return verifyCitation((data ?? []).map((p) => p.text), page, quote);
}

export async function saveRequirement(fd: FormData) {
  const { supabase, user } = await requireStaff();
  const tenderId = String(fd.get("tender_id"));
  const id = str(fd, "id");
  const r = requirementFromForm(fd);
  if (!r.text_en) redirect(`/admin/tenders/${tenderId}?error=reqtext`);
  const c = await checkCitation(supabase, r.source_file_id, r.source_page, r.source_quote);
  const row = {
    ...r, source_page: c.page, citation_verified: c.verified, reviewer_note: c.note,
    reviewed_by: user.id, reviewed_at: new Date().toISOString(),
  };
  if (id) {
    const { data: prev } = await supabase.from("tender_requirements").select("review_status").eq("id", id).single();
    await supabase.from("tender_requirements").update({
      ...row, review_status: prev?.review_status === "added_by_expert" ? "added_by_expert" : "edited",
    }).eq("id", id);
  } else {
    const { data: tender } = await supabase.from("tenders").select("is_sample").eq("id", tenderId).single();
    await supabase.from("tender_requirements").insert({
      ...row, tender_id: tenderId, review_status: "added_by_expert", confidence: "high", is_sample: tender?.is_sample ?? false,
    });
  }
  await markChangedIfLive(supabase, tenderId);
  redirect(`/admin/tenders/${tenderId}?${c.verified ? "reqsaved=1" : "requnverified=1"}#review`);
}

export async function publishTender(fd: FormData) {
  const { supabase, user } = await requireStaff();
  const id = String(fd.get("tender_id"));
  const [{ data: t }, { data: reqs }] = await Promise.all([
    supabase.from("tenders").select("closing_at,published_at,buyer_id").eq("id", id).single(),
    supabase.from("tender_requirements").select("review_status").eq("tender_id", id),
  ]);
  const drafts = (reqs ?? []).filter((r) => r.review_status === "ai_draft").length;
  const approved = (reqs ?? []).filter((r) => ["approved", "edited", "added_by_expert"].includes(r.review_status)).length;
  const problems = [
    !t?.closing_at && "closing",
    t?.closing_at && new Date(t.closing_at) < new Date() && "past",
    !t?.buyer_id && "buyer",
    drafts > 0 && "drafts",
    approved === 0 && "none",
  ].filter(Boolean);
  if (problems.length) redirect(`/admin/tenders/${id}?publish=${problems.join(",")}`);
  await supabase.from("tenders").update({
    status: "published", published_by: user.id, published_at: new Date().toISOString(),
    ...(t?.published_at ? { requirements_changed_at: new Date().toISOString() } : {}),
  }).eq("id", id);
  redirect(`/admin/tenders/${id}?published=1`);
}

export async function unpublishTender(fd: FormData) {
  const { supabase } = await requireStaff();
  const id = String(fd.get("tender_id"));
  const to = fd.get("to") === "cancelled" ? "cancelled" : "needs_review";
  await supabase.from("tenders").update({ status: to }).eq("id", id);
  redirect(`/admin/tenders/${id}`);
}

// ---- Reference data ------------------------------------------------------------

export async function saveClassLimit(fd: FormData) {
  const { supabase, user, role } = await requireStaff();
  if (role !== "admin") redirect("/admin/reference?error=role");
  const category = oneOf(str(fd, "category"), CRB_CATEGORIES, "building");
  const cls = intOrNull(str(fd, "class"));
  if (!cls || cls < 1 || cls > 7) redirect("/admin/reference?error=class");
  const raw = str(fd, "max_contract_value_tzs");
  const limit = raw ? parseTzs(raw) : null;
  if (limit !== null && Number.isNaN(limit)) redirect("/admin/reference?error=value");
  const source = str(fd, "source", 300);
  if (!source) redirect("/admin/reference?error=source");
  const verified = fd.get("verified") === "on";
  const { error } = await supabase.from("crb_class_limits").upsert({
    category, class: cls, max_contract_value_tzs: limit, source,
    verified_at: verified ? new Date().toISOString().slice(0, 10) : null, verified_by: verified ? user.id : null,
    is_sample: !verified,
  }, { onConflict: "category,class" });
  redirect(`/admin/reference?${error ? "error=save" : "saved=1"}`);
}

export async function addBuyer(fd: FormData) {
  const { supabase, role } = await requireStaff();
  if (role !== "admin") redirect("/admin/reference?error=role");
  const name = str(fd, "name", 200);
  if (!name) redirect("/admin/reference?error=name");
  const { error } = await supabase.from("buyers").insert({
    name, type: oneOf(str(fd, "type"), ["ministry", "agency", "lga", "parastatal", "donor_project", "private"], "agency"),
    region: str(fd, "region"),
  });
  redirect(`/admin/reference?${error ? "error=buyer" : "saved=1"}`);
}

// ---- Team ----------------------------------------------------------------------

export async function setStaffRole(fd: FormData) {
  const { supabase, role } = await requireStaff();
  if (role !== "admin") redirect("/admin/team?msg=role");
  const email = str(fd, "email", 200);
  const newRole = oneOf(str(fd, "role"), ["admin", "reviewer", "none"], "reviewer");
  if (!email) redirect("/admin/team?msg=email");
  const { data, error } = await supabase.rpc("set_staff_role", { p_email: email, p_role: newRole });
  redirect(`/admin/team?msg=${error ? "failed" : String(data)}`);
}
