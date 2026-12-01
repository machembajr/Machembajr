import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { fmtDate, roman, todayDar } from "@/lib/format";
import { expiryState } from "@/lib/expiry";
import { Badge, Card, Empty, Input, Notice, PageHeader, Select } from "@/components/ui";

type Row = {
  id: string; name: string; region: string | null; district: string | null; special_group: string; is_sample: boolean; created_at: string;
  brela_reg_no: string | null; tin: string | null;
  company_crb_registrations: { category: string; class: number }[];
  company_documents: { expiry_date: string | null }[];
  company_projects: { id: string }[];
  eligibility_checks: { id: string }[];
};

export default async function Companies({ searchParams }: PageProps<"/admin/companies">) {
  const sp = await searchParams;
  const { supabase, role } = await requireStaff();
  if (role !== "admin") {
    return <div><PageHeader title="Companies" /><Notice tone="info">Only admins can view company profiles.</Notice></div>;
  }
  const q = typeof sp.q === "string" ? sp.q.trim() : "";
  const show = typeof sp.show === "string" ? sp.show : "real";

  let query = supabase.from("companies")
    .select("id,name,region,district,special_group,is_sample,created_at,brela_reg_no,tin,company_crb_registrations(category,class),company_documents(expiry_date),company_projects(id),eligibility_checks(id)")
    .order("created_at", { ascending: false }).limit(200);
  if (q) query = query.ilike("name", `%${q.replace(/[%_,()]/g, " ")}%`);
  if (show === "real") query = query.eq("is_sample", false);
  if (show === "sample") query = query.eq("is_sample", true);
  const { data } = await query;
  const rows = (data ?? []) as unknown as Row[];
  const today = todayDar();

  return (
    <div>
      <PageHeader title="Companies" subtitle={`${rows.length} shown. Opening a company is logged.`} />
      <form className="mb-4 grid gap-2 sm:grid-cols-[1fr_auto_auto]" method="get">
        <Input name="q" defaultValue={q} placeholder="Search company name" />
        <Select name="show" defaultValue={show}>
          <option value="real">Real companies</option>
          <option value="sample">SAMPLE companies</option>
          <option value="all">All</option>
        </Select>
        <button className="min-h-11 rounded-xl bg-brand px-4 font-semibold text-white">Search</button>
      </form>
      {rows.length === 0 && <Empty>No companies yet{show === "real" ? " (switch to “All” to include SAMPLE companies)" : ""}.</Empty>}
      <ul className="grid gap-2 md:grid-cols-2">
        {rows.map((c) => {
          const states = c.company_documents.map((d) => expiryState(d.expiry_date, today).state);
          const expired = states.filter((s) => s === "expired").length;
          const soon = states.filter((s) => s === "soon").length;
          const profileBits = [c.brela_reg_no && c.tin, c.company_crb_registrations.length > 0, c.company_projects.length > 0].filter(Boolean).length;
          return (
            <li key={c.id}>
              <Link href={`/admin/companies/${c.id}`} className="block h-full">
                <Card className="h-full space-y-2 hover:border-brand">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{c.name}</span>
                    {c.is_sample && <Badge tone="sample">SAMPLE</Badge>}
                  </div>
                  <div className="text-sm text-muted">{[c.district, c.region].filter(Boolean).join(", ") || "No location"} · joined {fmtDate(c.created_at, "en")}</div>
                  <div className="flex flex-wrap gap-1.5">
                    {c.company_crb_registrations.length
                      ? c.company_crb_registrations.map((r, i) => <Badge key={i} tone="info">{r.category} {roman(r.class)}</Badge>)
                      : <Badge tone="warn">No CRB</Badge>}
                    {c.special_group !== "none" && <Badge>{c.special_group}</Badge>}
                  </div>
                  <div className="flex flex-wrap gap-3 text-xs text-muted">
                    <span>{c.company_documents.length} docs</span>
                    {expired > 0 && <span className="font-semibold text-bad">{expired} expired</span>}
                    {soon > 0 && <span className="font-semibold text-warn-dark">{soon} expiring</span>}
                    <span>{c.company_projects.length} projects</span>
                    <span>{c.eligibility_checks.length} checks</span>
                    <span>profile {profileBits}/3 basics</span>
                  </div>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
