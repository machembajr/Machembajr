import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireCompany } from "@/lib/auth";
import { KIND_ORDER, TENDER_COLUMNS, type TenderRow } from "@/lib/tenders";
import { daysUntil, fmtDate, roman, tzs } from "@/lib/format";
import { runCheck } from "../../actions";
import { Badge, Card, Notice, PageHeader, SectionTitle } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { Citation } from "@/components/Citation";

export default async function TenderDetail({ params, searchParams }: PageProps<"/app/tenders/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase, company } = await requireCompany();
  const [t, locale] = await Promise.all([getTranslations("tender"), getLocale()]);
  const { data } = await supabase.from("tenders").select(TENDER_COLUMNS).eq("id", id).maybeSingle();
  if (!data) notFound();
  const tender = data as unknown as TenderRow;

  const [{ data: reqs }, { data: files }, { data: lastCheck }] = await Promise.all([
    supabase.from("tender_requirements").select("id,kind,text_en,text_sw,mandatory,source_page,source_clause,source_quote,citation_verified").eq("tender_id", id),
    supabase.from("tender_files").select("id,file_name,is_addendum,version").eq("tender_id", id).order("version"),
    supabase.from("eligibility_checks").select("id,verdict,label,created_at").eq("tender_id", id).eq("company_id", company.id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const sorted = [...(reqs ?? [])].sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  const days = daysUntil(tender.closing_at);
  const changedSinceCheck = lastCheck && tender.requirements_changed_at && tender.requirements_changed_at > lastCheck.created_at;
  const tri = (v: string) => t(`tri.${v}` as "tri.yes");

  const facts: [string, React.ReactNode][] = [
    [t("buyer"), tender.buyers?.name ?? "–"],
    [t("ref"), tender.ref_no ?? "–"],
    [t("closing"), <span key="c">{fmtDate(tender.closing_at, locale, true)}{days !== null && days >= 0 && <span className="text-muted"> ({t("daysLeft", { days })})</span>}</span>],
    [t("value"), tzs(tender.estimated_value_tzs) ?? <em key="v" className="text-muted">{t("valueNotStated")}</em>],
    [t("crb"), tender.crb_class_required ? t("classReq", { c: roman(tender.crb_class_required), cat: tender.crb_category_required ? t(`cat.${tender.crb_category_required}` as "cat.building") : "" }) : t("notStated")],
    [t("bidSecurity"), tender.bid_security_type === "guarantee"
      ? `${t("guarantee")}${tender.bid_security_amount_tzs ? ` · ${tzs(tender.bid_security_amount_tzs)}` : ""}`
      : t(`security.${tender.bid_security_type}` as "security.none")],
    [t("siteVisit"), tender.site_visit_at ? `${fmtDate(tender.site_visit_at, locale, true)} · ${t("mandatory")}: ${tri(tender.site_visit_mandatory)}` : tri(tender.site_visit_mandatory)],
    [t("clarification"), fmtDate(tender.clarification_deadline, locale, true)],
    [t("jv"), tri(tender.jv_allowed)],
    [t("specialGroups"), tri(tender.reserved_for_special_groups)],
    [t("method"), tender.procurement_method ?? "–"],
    [t("region"), tender.region ?? "–"],
  ];

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={tender.title} back={{ href: "/app/tenders", label: t("back") }}
        subtitle={<span className="flex flex-wrap gap-1.5 pt-1">
          <Badge tone="info">✓ {t("verified")}</Badge>
          {tender.status === "closed" && <Badge>{t("closed")}</Badge>}
          {tender.is_sample && <Badge tone="sample">{t("sample")}</Badge>}
        </span>} />
      {sp.error && <div className="mb-3"><Notice tone="bad">{t("checkError")}</Notice></div>}
      {changedSinceCheck && <div className="mb-3"><Notice tone="warn">{t("changed")}</Notice></div>}

      <Card className="space-y-3">
        {lastCheck && (
          <Link href={`/app/tenders/${id}/check`} className="block rounded-xl bg-paper p-3 text-sm">
            {t("lastCheck")}: <strong>{t(`verdict.${lastCheck.verdict}` as "verdict.yes")} · {t(`label.${lastCheck.label}` as "label.good_fit")}</strong> → {t("seeResult")}
          </Link>
        )}
        <form action={runCheck}>
          <input type="hidden" name="tender_id" value={id} />
          <SubmitButton className="w-full text-base" pendingText={t("checking")}>{t("canIBid")}</SubmitButton>
        </form>
        <p className="text-xs text-muted">{t("disclaimer")}</p>
      </Card>

      <SectionTitle>{t("keyFacts")}</SectionTitle>
      <Card>
        <dl className="grid grid-cols-[minmax(0,40%)_1fr] gap-x-3 gap-y-2 text-sm">
          {facts.map(([k, v]) => (
            <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>
          ))}
        </dl>
      </Card>

      <SectionTitle>{t("requirements")}</SectionTitle>
      {sorted.length === 0 ? (
        <Notice tone="warn">{t("noRequirements")}</Notice>
      ) : (
        <ul className="space-y-2">
          {sorted.map((r) => (
            <li key={r.id}>
              <Card className="space-y-1 p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t(`kind.${r.kind}` as "kind.other")}</span>
                  {!r.mandatory && <Badge>{t("optional")}</Badge>}
                </div>
                <p className="text-sm">{locale === "sw" && r.text_sw ? r.text_sw : r.text_en}</p>
                <Citation page={r.source_page} clause={r.source_clause} quote={r.source_quote} verified={r.citation_verified} />
              </Card>
            </li>
          ))}
        </ul>
      )}

      {(files ?? []).length > 0 && (
        <>
          <SectionTitle>{t("files")}</SectionTitle>
          <ul className="space-y-1">
            {(files ?? []).map((f) => (
              <li key={f.id}>
                <a href={`/tender-files/${f.id}`} target="_blank" rel="noopener" className="inline-flex min-h-10 items-center text-sm font-semibold text-brand">
                  📄 {f.file_name ?? t("document")} {f.is_addendum && `(${t("addendum")})`}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {tender.source_url && (
        <p className="mt-4 text-sm"><a href={tender.source_url} target="_blank" rel="noopener noreferrer" className="text-brand underline">{t("source")}</a></p>
      )}
      <p className="mt-6 text-xs text-muted">{t("noSubmit")}</p>
    </div>
  );
}
