import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Company } from "@/lib/auth";
import type { Section } from "@/lib/profile";

async function count(supabase: SupabaseClient, table: string, companyId: string, docType?: string) {
  let q = supabase.from(table).select("id", { count: "exact", head: true }).eq("company_id", companyId);
  if (docType) q = q.eq("document_type_code", docType);
  const { count: c } = await q;
  return c ?? 0;
}

export async function sectionStatus(supabase: SupabaseClient, company: Company): Promise<Record<Section, boolean>> {
  const [crb, tax, projects, staff, equipment, fin] = await Promise.all([
    count(supabase, "company_crb_registrations", company.id),
    count(supabase, "company_documents", company.id, "tax_clearance"),
    count(supabase, "company_projects", company.id),
    count(supabase, "company_staff", company.id),
    count(supabase, "company_equipment", company.id),
    count(supabase, "company_financials", company.id),
  ]);
  return {
    basics: !!(company.brela_reg_no && company.tin && company.region),
    crb: crb > 0,
    legal: tax > 0,
    projects: projects > 0,
    staff: staff > 0,
    equipment: equipment > 0,
    finances: fin > 0,
  };
}
