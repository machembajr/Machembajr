/**
 * Row-level-security tests against the live Supabase project, using the SAMPLE accounts.
 * Run with: npm run test:rls   (needs .env.local with SAMPLE_PW_* set)
 */
import { config } from "dotenv";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";

config({ path: ".env.local" });

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

const A_COMPANY = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const B_COMPANY = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

async function signIn(email: string, password: string) {
  const c = createClient(URL, KEY, { auth: { persistSession: false } });
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return c;
}

let a: SupabaseClient, b: SupabaseClient, admin: SupabaseClient, anon: SupabaseClient;

beforeAll(async () => {
  a = await signIn("sample.owner.a@example.com", process.env.SAMPLE_PW_A!);
  b = await signIn("sample.owner.b@example.com", process.env.SAMPLE_PW_B!);
  admin = await signIn("sample.admin@example.com", process.env.SAMPLE_PW_ADMIN!);
  anon = createClient(URL, KEY, { auth: { persistSession: false } });
});

const companyTables = [
  "company_documents",
  "company_crb_registrations",
  "company_financials",
  "company_credit_facilities",
  "company_projects",
  "company_staff",
  "company_equipment",
];

describe("company data isolation", () => {
  it("each company sees only its own company row", async () => {
    const ra = await a.from("companies").select("id");
    const rb = await b.from("companies").select("id");
    expect(ra.data?.map((r) => r.id)).toEqual([A_COMPANY]);
    expect(rb.data?.map((r) => r.id)).toEqual([B_COMPANY]);
  });

  it.each(companyTables)("%s: company B cannot read company A rows", async (t) => {
    const { data, error } = await b.from(t).select("company_id").eq("company_id", A_COMPANY);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("company B cannot insert into company A", async () => {
    const { error } = await b.from("company_staff").insert({ company_id: A_COMPANY, name: "x", position: "x" });
    expect(error).not.toBeNull();
  });

  it("company B cannot update company A", async () => {
    const { data } = await b.from("companies").update({ name: "hacked" }).eq("id", A_COMPANY).select();
    expect(data ?? []).toEqual([]);
  });

  it("admin can READ company data (to verify companies)", async () => {
    const { data } = await admin.from("company_documents").select("id").eq("company_id", A_COMPANY);
    expect((data ?? []).length).toBeGreaterThan(0);
  });

  it("admin cannot CHANGE or DELETE company data", async () => {
    const upd = await admin.from("companies").update({ name: "changed by admin" }).eq("id", A_COMPANY).select();
    expect(upd.data ?? []).toEqual([]);
    const del = await admin.from("company_staff").delete().eq("company_id", A_COMPANY).select();
    expect(del.data ?? []).toEqual([]);
  });

  it("company users cannot list other companies' people or the admin log", async () => {
    const people = await b.rpc("company_people", { p_company: A_COMPANY });
    expect(people.data ?? []).toEqual([]);
    const log = await b.from("admin_access_log").select("*").limit(1);
    expect(log.data ?? []).toEqual([]);
    const logIt = await b.rpc("log_admin_access", { p_company: A_COMPANY, p_action: "view_company" });
    expect(logIt.error).not.toBeNull();
  });

  it("company users cannot grant themselves a staff role", async () => {
    const r = await a.rpc("set_staff_role", { p_email: "sample.owner.a@example.com", p_role: "admin" });
    expect(r.error).not.toBeNull();
  });

  it("anonymous visitors see nothing", async () => {
    for (const t of ["companies", "tenders", ...companyTables]) {
      const { data } = await anon.from(t).select("*").limit(1);
      expect(data ?? []).toEqual([]);
    }
  });

  it("company B cannot list company A storage files", async () => {
    const { data } = await b.storage.from("company-docs").list(A_COMPANY);
    expect(data ?? []).toEqual([]);
  });

  it("company B cannot upload into company A's folder", async () => {
    const { error } = await b.storage
      .from("company-docs")
      .upload(`${A_COMPANY}/intrusion.pdf`, new Blob(["%PDF-1.4"], { type: "application/pdf" }));
    expect(error).not.toBeNull();
  });
});

describe("tenders visibility", () => {
  it("companies never see draft / needs_review tenders", async () => {
    const { data } = await a.from("tenders").select("status");
    for (const r of data ?? []) expect(["published", "closed"]).toContain(r.status);
  });

  it("companies cannot write tenders", async () => {
    const { error } = await a.from("tenders").insert({ title: "x" });
    expect(error).not.toBeNull();
  });

  it("companies cannot read extraction runs, pages or audit log", async () => {
    for (const t of ["extraction_runs", "tender_pages", "audit_log"]) {
      const { data } = await a.from(t).select("*").limit(1);
      expect(data ?? []).toEqual([]);
    }
  });

  it("companies only see approved requirements", async () => {
    const { data } = await a.from("tender_requirements").select("review_status");
    for (const r of data ?? []) expect(["approved", "edited", "added_by_expert"]).toContain(r.review_status);
  });

  it("staff can see all tenders including drafts", async () => {
    const { data } = await admin.from("tenders").select("id");
    expect((data ?? []).length).toBeGreaterThanOrEqual(4);
  });
});

describe("roles", () => {
  it("a company user cannot make themselves staff", async () => {
    const me = (await a.auth.getUser()).data.user!.id;
    const { error } = await a.from("staff_roles").insert({ user_id: me, role: "admin" });
    expect(error).not.toBeNull();
  });

  it("a company user cannot create a second company", async () => {
    const { error } = await a.rpc("create_my_company", { p_name: "Second Co" });
    expect(error).not.toBeNull();
  });

  it("reminder generator is not callable by users", async () => {
    const { error } = await a.rpc("generate_document_reminders");
    expect(error).not.toBeNull();
  });
});
