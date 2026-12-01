import { getTranslations } from "next-intl/server";
import { requireCompany } from "@/lib/auth";
import { TENDER_COLUMNS, type TenderRow } from "@/lib/tenders";
import { isoInDays, parseTzs, roman } from "@/lib/format";
import { CRB_CATEGORIES } from "@/lib/profile";
import { Empty, Field, Input, LinkButton, PageHeader, Select } from "@/components/ui";
import { TenderCard } from "@/components/TenderCard";
import { MoneyInput } from "@/components/MoneyInput";

export default async function TendersPage({ searchParams }: PageProps<"/app/tenders">) {
  const sp = await searchParams;
  const str = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : "");
  const { supabase } = await requireCompany();
  const t = await getTranslations("tenders");

  let q = supabase.from("tenders").select(TENDER_COLUMNS).order("closing_at", { ascending: true, nullsFirst: false }).limit(100);
  q = str("closed") === "1" ? q.in("status", ["published", "closed"]) : q.eq("status", "published");
  if (str("q")) q = q.ilike("title", `%${str("q").replace(/[%_,()]/g, " ")}%`);
  if (str("sector")) q = q.eq("sector", str("sector"));
  if (str("region")) q = q.eq("region", str("region"));
  if (str("buyer")) q = q.eq("buyer_id", str("buyer"));
  if (str("category")) q = q.eq("crb_category_required", str("category"));
  const cls = Number(str("class"));
  if (cls >= 1 && cls <= 7) q = q.or(`crb_class_required.is.null,crb_class_required.gte.${cls}`);
  const within = Number(str("within"));
  if (within > 0) q = q.lte("closing_at", isoInDays(within));
  const vmin = parseTzs(str("vmin")), vmax = parseTzs(str("vmax"));
  const includeUnstated = str("unstated") !== "0";
  const rangeParts: string[] = [];
  if (vmin !== null && !Number.isNaN(vmin)) rangeParts.push(`estimated_value_tzs.gte.${vmin}`);
  if (vmax !== null && !Number.isNaN(vmax)) rangeParts.push(`estimated_value_tzs.lte.${vmax}`);
  if (rangeParts.length) {
    const range = rangeParts.length === 2 ? `and(${rangeParts.join(",")})` : rangeParts[0];
    q = q.or(includeUnstated ? `${range},estimated_value_tzs.is.null` : range);
  } else if (!includeUnstated) {
    q = q.not("estimated_value_tzs", "is", null);
  }

  const [{ data: tenders }, { data: meta }, { data: buyers }] = await Promise.all([
    q,
    supabase.from("tenders").select("sector,region").in("status", ["published", "closed"]),
    supabase.from("buyers").select("id,name").order("name"),
  ]);
  const sectors = [...new Set((meta ?? []).map((m) => m.sector).filter(Boolean))].sort() as string[];
  const regions = [...new Set((meta ?? []).map((m) => m.region).filter(Boolean))].sort() as string[];
  const active = ["q", "sector", "region", "buyer", "category", "class", "within", "vmin", "vmax", "unstated", "closed"].filter((k) => str(k)).length;

  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      <details className="mb-4 rounded-2xl border border-line bg-white p-4" open={active > 0}>
        <summary className="flex items-center justify-between font-semibold text-brand">
          <span>{t("filters")}{active > 0 && ` (${active})`}</span>
        </summary>
        <form className="mt-3 grid grid-cols-2 gap-3" method="get">
          <div className="col-span-2"><Field label={t("search")}><Input name="q" defaultValue={str("q")} /></Field></div>
          <Field label={t("sector")}>
            <Select name="sector" defaultValue={str("sector")}><option value="">{t("all")}</option>{sectors.map((s) => <option key={s}>{s}</option>)}</Select>
          </Field>
          <Field label={t("region")}>
            <Select name="region" defaultValue={str("region")}><option value="">{t("all")}</option>{regions.map((s) => <option key={s}>{s}</option>)}</Select>
          </Field>
          <div className="col-span-2">
            <Field label={t("buyer")}>
              <Select name="buyer" defaultValue={str("buyer")}><option value="">{t("all")}</option>{(buyers ?? []).map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}</Select>
            </Field>
          </div>
          <Field label={t("category")}>
            <Select name="category" defaultValue={str("category")}><option value="">{t("all")}</option>{CRB_CATEGORIES.map((c) => <option key={c} value={c}>{t(`cat.${c}`)}</option>)}</Select>
          </Field>
          <Field label={t("myClass")}>
            <Select name="class" defaultValue={str("class")}><option value="">{t("all")}</option>{[1, 2, 3, 4, 5, 6, 7].map((c) => <option key={c} value={c}>{t("classN", { c: roman(c) })}</option>)}</Select>
          </Field>
          <Field label={t("closingWithin")}>
            <Select name="within" defaultValue={str("within")}>
              <option value="">{t("any")}</option>
              {[7, 14, 30].map((d) => <option key={d} value={d}>{t("nDays", { d })}</option>)}
            </Select>
          </Field>
          <Field label={t("showClosed")}>
            <Select name="closed" defaultValue={str("closed")}><option value="">{t("no")}</option><option value="1">{t("yes")}</option></Select>
          </Field>
          <Field label={t("valueMin")}><MoneyInput name="vmin" defaultValue={vmin !== null && !Number.isNaN(vmin) ? vmin : null} /></Field>
          <Field label={t("valueMax")}><MoneyInput name="vmax" defaultValue={vmax !== null && !Number.isNaN(vmax) ? vmax : null} /></Field>
          <div className="col-span-2">
            <Field label={t("includeUnstated")}>
              <Select name="unstated" defaultValue={str("unstated")}><option value="">{t("yes")}</option><option value="0">{t("no")}</option></Select>
            </Field>
          </div>
          <button className="col-span-1 min-h-11 rounded-xl bg-brand font-semibold text-white">{t("apply")}</button>
          <LinkButton href="/app/tenders" variant="secondary">{t("clear")}</LinkButton>
        </form>
      </details>
      <p className="mb-2 text-sm text-muted">{t("count", { n: tenders?.length ?? 0 })}</p>
      <ul className="grid gap-2 md:grid-cols-2">
        {(tenders ?? []).length === 0 && <li className="md:col-span-2"><Empty>{t("empty")}</Empty></li>}
        {((tenders ?? []) as unknown as TenderRow[]).map((x) => (
          <li key={x.id}><TenderCard t={x} href={`/app/tenders/${x.id}`} /></li>
        ))}
      </ul>
    </div>
  );
}
