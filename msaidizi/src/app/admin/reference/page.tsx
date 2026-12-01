import { requireStaff } from "@/lib/auth";
import { fmtDate, roman, tzs } from "@/lib/format";
import { CRB_CATEGORIES, REGIONS } from "@/lib/profile";
import { addBuyer, saveClassLimit } from "../actions";
import { Badge, Card, Field, Input, Notice, PageHeader, SectionTitle, Select } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { MoneyInput } from "@/components/MoneyInput";

export default async function Reference({ searchParams }: PageProps<"/admin/reference">) {
  const sp = await searchParams;
  const { supabase, role } = await requireStaff();
  const [{ data: limits }, { data: buyers }, { data: types }] = await Promise.all([
    supabase.from("crb_class_limits").select("*").order("category").order("class"),
    supabase.from("buyers").select("*").order("name"),
    supabase.from("document_types").select("*").order("sort_order"),
  ]);
  const unverified = (limits ?? []).filter((l) => !l.verified_at).length;

  return (
    <div>
      <PageHeader title="Reference data" subtitle={role === "admin" ? "Admins can edit." : "Read only for reviewers."} />
      {sp.saved && <Notice tone="good">Saved.</Notice>}
      {sp.error && <Notice tone="bad">Could not save ({String(sp.error)}).</Notice>}

      <SectionTitle>CRB class contract limits</SectionTitle>
      {unverified > 0 && (
        <div className="mb-2"><Notice tone="warn">{unverified} limits are SAMPLE placeholders, not official figures. The “Can I bid?” value check relies on them. Replace them with current CRB figures and tick “verified” before launch.</Notice></div>
      )}
      <Card className="overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="bg-paper text-xs text-muted"><tr><th className="p-2">Category</th><th>Class</th><th>Max contract value</th><th>Status</th><th>Source</th></tr></thead>
          <tbody>
            {(limits ?? []).map((l) => (
              <tr key={l.id} className="border-t border-line">
                <td className="p-2">{l.category}</td><td>{roman(l.class)}</td>
                <td>{l.max_contract_value_tzs === null ? "No limit" : tzs(l.max_contract_value_tzs)}</td>
                <td>{l.verified_at ? <Badge tone="good">verified {fmtDate(l.verified_at, "en")}</Badge> : <Badge tone="sample">SAMPLE</Badge>}</td>
                <td className="max-w-56 truncate text-xs text-muted" title={l.source}>{l.source}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
      {role === "admin" && (
        <details className="mt-2 rounded-2xl border border-line bg-white p-4">
          <summary className="font-semibold text-brand">Set a class limit</summary>
          <form action={saveClassLimit} className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Category"><Select name="category">{CRB_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select></Field>
            <Field label="Class"><Select name="class">{[1, 2, 3, 4, 5, 6, 7].map((c) => <option key={c} value={c}>Class {roman(c)}</option>)}</Select></Field>
            <Field label="Max contract value (TZS)" hint="Empty = no upper limit"><MoneyInput name="max_contract_value_tzs" /></Field>
            <Field label="Source (document, date)"><Input name="source" required /></Field>
            <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" name="verified" className="size-5 accent-brand" /> I verified this against the current official CRB figures</label>
            <div className="sm:col-span-2"><SubmitButton className="w-full">Save limit</SubmitButton></div>
          </form>
        </details>
      )}

      <SectionTitle>Buyers (procuring entities)</SectionTitle>
      <Card>
        <ul className="divide-y divide-line text-sm">
          {(buyers ?? []).map((b) => (
            <li key={b.id} className="flex items-center justify-between gap-2 py-2">
              <span>{b.name} <span className="text-muted">· {b.type} · {b.region ?? "–"}</span></span>
              {b.is_sample && <Badge tone="sample">SAMPLE</Badge>}
            </li>
          ))}
        </ul>
        {role === "admin" && (
          <form action={addBuyer} className="mt-3 grid gap-3 border-t border-line pt-3 sm:grid-cols-3">
            <Field label="Name"><Input name="name" required /></Field>
            <Field label="Type"><Select name="type">{["ministry", "agency", "lga", "parastatal", "donor_project", "private"].map((t) => <option key={t}>{t}</option>)}</Select></Field>
            <Field label="Region"><Select name="region"><option value="">–</option>{REGIONS.map((r) => <option key={r}>{r}</option>)}</Select></Field>
            <div className="sm:col-span-3"><SubmitButton className="w-full" variant="secondary">Add buyer</SubmitButton></div>
          </form>
        )}
      </Card>

      <SectionTitle>Document types</SectionTitle>
      <Card className="text-sm">
        <ul className="divide-y divide-line">
          {(types ?? []).map((t) => (
            <li key={t.code} className="py-1.5"><code className="text-xs">{t.code}</code> · {t.name_en} / <span className="text-muted">{t.name_sw}</span>{t.has_expiry && <Badge className="ml-1">expires</Badge>}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
