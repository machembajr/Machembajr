import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { fmtDate, roman, todayDar, tzs } from "@/lib/format";
import { expiryState } from "@/lib/expiry";
import { Badge, Card, Notice, PageHeader, SectionTitle, type Tone } from "@/components/ui";

const LABEL: Record<string, [string, Tone]> = {
  good_fit: ["Good fit", "good"], needs_partner: ["Needs partner", "warn"], too_large: ["Too large for now", "bad"], check_manually: ["Check manually", "warn"],
};

function Table({ head, rows }: { head: string[]; rows: (React.ReactNode)[][] }) {
  if (rows.length === 0) return <p className="text-sm text-muted">None recorded.</p>;
  return (
    <div className="-mx-1 max-w-full overflow-x-auto px-1">
      <table className="w-full min-w-[480px] text-left text-sm">
        <thead className="text-xs text-muted"><tr>{head.map((h) => <th key={h} className="py-1.5 pr-3 font-medium">{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i} className="border-t border-line align-top">{r.map((c, j) => <td key={j} className="py-1.5 pr-3">{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

export default async function CompanyDetail({ params }: PageProps<"/admin/companies/[id]">) {
  const { id } = await params;
  const { supabase, role } = await requireStaff();
  if (role !== "admin") notFound();

  const { data: c } = await supabase.from("companies").select("*").eq("id", id).maybeSingle();
  if (!c) notFound();
  await supabase.rpc("log_admin_access", { p_company: id, p_action: "view_company" });

  const [people, crb, docs, types, fin, credit, projects, staff, equipment, checks, log] = await Promise.all([
    supabase.rpc("company_people", { p_company: id }),
    supabase.from("company_crb_registrations").select("*").eq("company_id", id).order("class"),
    supabase.from("company_documents").select("*").eq("company_id", id).order("expiry_date", { ascending: true, nullsFirst: false }),
    supabase.from("document_types").select("code,name_en"),
    supabase.from("company_financials").select("*").eq("company_id", id).order("year", { ascending: false }),
    supabase.from("company_credit_facilities").select("*").eq("company_id", id),
    supabase.from("company_projects").select("*").eq("company_id", id).order("end_date", { ascending: false, nullsFirst: true }),
    supabase.from("company_staff").select("*").eq("company_id", id).order("years_experience", { ascending: false, nullsFirst: false }),
    supabase.from("company_equipment").select("*").eq("company_id", id),
    supabase.from("eligibility_checks").select("id,verdict,label,created_at,tender_id,tenders(title)").eq("company_id", id).order("created_at", { ascending: false }).limit(20),
    supabase.from("admin_access_log").select("action,created_at").eq("company_id", id).order("created_at", { ascending: false }).limit(5),
  ]);
  const typeName = (code: string) => types.data?.find((t) => t.code === code)?.name_en ?? code;
  const today = todayDar();
  const docRows = docs.data ?? [];
  const expired = docRows.filter((d) => expiryState(d.expiry_date, today).state === "expired").length;
  const turnover = (fin.data ?? []).slice(0, 3);
  const avg = turnover.length ? turnover.reduce((s, f) => s + Number(f.turnover_tzs), 0) / turnover.length : null;

  return (
    <div>
      <PageHeader title={c.name} back={{ href: "/admin/companies", label: "Companies" }}
        subtitle={<span className="flex flex-wrap gap-1.5 pt-1">
          {c.is_sample && <Badge tone="sample">SAMPLE</Badge>}
          {(crb.data ?? []).map((r) => <Badge key={r.id} tone="info">{r.category} Class {roman(r.class)}</Badge>)}
          {c.special_group !== "none" && <Badge>{c.special_group} group</Badge>}
          {expired > 0 && <Badge tone="bad">{expired} expired document(s)</Badge>}
        </span>} />
      <Notice tone="neutral"><span className="text-xs">Read-only view. Your visit is recorded in the access log. Only use this data to verify the company.</span></Notice>

      <div className="mt-4 grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <Card className="space-y-2">
          <h2 className="font-bold">Company details</h2>
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {([
              ["BRELA no.", c.brela_reg_no], ["TIN", c.tin], ["VAT no.", c.vat_no], ["Region", c.region], ["District", c.district],
              ["Address", c.address], ["Heard about us", c.referral_source], ["Joined", fmtDate(c.created_at, "en")],
            ] as [string, string | null][]).map(([k, v]) => (
              <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="break-words">{v || "–"}</dd></div>
            ))}
          </dl>
        </Card>

        <Card className="space-y-2">
          <h2 className="font-bold">People</h2>
          <Table head={["Name", "Email", "Phone", "Role", "Last login"]} rows={((people.data ?? []) as { email: string; full_name: string | null; phone: string | null; role: string; last_sign_in_at: string | null }[]).map((p) => [
            p.full_name ?? "–", <a key="e" href={`mailto:${p.email}`} className="break-all text-brand underline">{p.email}</a>, p.phone ?? "–", p.role, fmtDate(p.last_sign_in_at, "en", true),
          ])} />
        </Card>
      </div>

      <SectionTitle>Documents ({docRows.length})</SectionTitle>
      <Card>
        <Table head={["Document", "Type", "Issued", "Expires", "Status", ""]} rows={docRows.map((d) => {
          const e = expiryState(d.expiry_date, today);
          return [
            d.title, typeName(d.document_type_code), fmtDate(d.issue_date, "en"), fmtDate(d.expiry_date, "en"),
            e.state === "expired" ? <Badge key="s" tone="bad">Expired</Badge> : e.state === "soon" ? <Badge key="s" tone="warn">{e.days} days left</Badge> : e.state === "valid" ? <Badge key="s" tone="good">Valid</Badge> : <Badge key="s">No expiry</Badge>,
            d.storage_path ? <a key="o" href={`/admin/companies/${id}/documents/${d.id}/open`} target="_blank" rel="noopener" className="font-semibold text-brand">Open</a> : <span key="o" className="text-xs text-muted">no file</span>,
          ];
        })} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section>
          <SectionTitle>Finances</SectionTitle>
          <Card className="space-y-3">
            <p className="text-sm">Average turnover (last {turnover.length} yr): <strong>{avg !== null ? tzs(avg) : "–"}</strong></p>
            <Table head={["Year", "Turnover"]} rows={(fin.data ?? []).map((f) => [f.year, tzs(f.turnover_tzs)])} />
            <Table head={["Bank", "Credit line", "Valid until"]} rows={(credit.data ?? []).map((f) => [f.bank, tzs(f.amount_tzs), fmtDate(f.valid_until, "en")])} />
          </Card>
        </section>
        <section>
          <SectionTitle>CRB registrations</SectionTitle>
          <Card>
            <Table head={["Category", "Class", "Reg. no.", "Expires"]} rows={(crb.data ?? []).map((r) => [r.category, roman(r.class), r.reg_no ?? "–", fmtDate(r.expiry_date, "en")])} />
          </Card>
        </section>
      </div>

      <SectionTitle>Experience ({projects.data?.length ?? 0})</SectionTitle>
      <Card>
        <Table head={["Project", "Client", "Category", "Value", "Status", "Role", "Ended"]} rows={(projects.data ?? []).map((p) => [
          p.name, p.client ?? "–", p.category ?? "–", tzs(p.value_tzs) ?? "–", p.status, p.role, fmtDate(p.end_date, "en"),
        ])} />
      </Card>

      <div className="grid gap-4 lg:grid-cols-2 [&>*]:min-w-0">
        <section>
          <SectionTitle>Key staff ({staff.data?.length ?? 0})</SectionTitle>
          <Card><Table head={["Name", "Position", "Years", "Body"]} rows={(staff.data ?? []).map((s) => [s.name, s.position, s.years_experience ?? "–", s.professional_body ?? "–"])} /></Card>
        </section>
        <section>
          <SectionTitle>Equipment ({equipment.data?.length ?? 0})</SectionTitle>
          <Card><Table head={["Type", "Qty", "Capacity", "Ownership"]} rows={(equipment.data ?? []).map((e) => [e.type, e.quantity, e.capacity ?? "–", e.ownership])} /></Card>
        </section>
      </div>

      <SectionTitle>“Can I bid?” history</SectionTitle>
      <Card>
        <Table head={["Tender", "Result", "When"]} rows={((checks.data ?? []) as unknown as { tender_id: string; label: string; created_at: string; tenders: { title: string } | null }[]).map((ch) => [
          <Link key="t" href={`/admin/tenders/${ch.tender_id}`} className="text-brand underline">{ch.tenders?.title ?? "Tender"}</Link>,
          <Badge key="l" tone={LABEL[ch.label]?.[1] ?? "neutral"}>{LABEL[ch.label]?.[0] ?? ch.label}</Badge>,
          fmtDate(ch.created_at, "en", true),
        ])} />
      </Card>

      <p className="mt-4 text-xs text-muted">Recent admin access: {(log.data ?? []).map((l) => `${l.action.replace("_", " ")} ${fmtDate(l.created_at, "en", true)}`).join(" · ") || "–"}</p>
    </div>
  );
}
