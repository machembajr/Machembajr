import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireCompany } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { runCheck } from "../../../actions";
import { Badge, Card, cx, Notice, PageHeader, SectionTitle, type Tone } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { Citation } from "@/components/Citation";

const VERDICT_TONE: Record<string, string> = {
  yes: "border-good bg-good/10 text-good",
  not_yet: "border-warn bg-warn/10 text-warn-dark",
  no: "border-bad bg-bad/10 text-bad",
};
const STATUS_TONE: Record<string, Tone> = { met: "good", missing: "bad", unclear: "warn" };
const STATUS_ICON: Record<string, string> = { met: "✓", missing: "✗", unclear: "?" };

type Item = {
  id: string; status: "met" | "missing" | "unclear"; reason_code: string; explanation_en: string; explanation_sw: string;
  partner_could_fill: boolean;
  tender_requirements: { kind: string; text_en: string; text_sw: string | null; mandatory: boolean; source_page: number | null; source_clause: string | null; source_quote: string | null; citation_verified: boolean } | null;
};

export default async function CheckPage({ params }: PageProps<"/app/tenders/[id]/check">) {
  const { id } = await params;
  const { supabase, company } = await requireCompany();
  const [t, locale] = await Promise.all([getTranslations("check"), getLocale()]);

  const { data: tender } = await supabase.from("tenders").select("id,title,is_sample,requirements_changed_at").eq("id", id).maybeSingle();
  if (!tender) notFound();
  const { data: check } = await supabase.from("eligibility_checks").select("id,verdict,label,summary,created_at,rules_version")
    .eq("tender_id", id).eq("company_id", company.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (!check) redirect(`/app/tenders/${id}`);

  const [{ data: itemsRaw }, { data: prepare }] = await Promise.all([
    supabase.from("eligibility_check_items")
      .select("id,status,reason_code,explanation_en,explanation_sw,partner_could_fill,tender_requirements(kind,text_en,text_sw,mandatory,source_page,source_clause,source_quote,citation_verified)")
      .eq("check_id", check.id),
    supabase.from("tender_requirements").select("id,kind,text_en,text_sw,source_page,source_clause,source_quote,citation_verified")
      .eq("tender_id", id).in("kind", ["bid_security", "key_date"]),
  ]);
  const items = (itemsRaw ?? []) as unknown as Item[];
  const summary = check.summary as { reasons_en?: string[]; reasons_sw?: string[] };
  const reasons = (locale === "sw" ? summary.reasons_sw : summary.reasons_en) ?? [];
  const groups = (["missing", "unclear", "met"] as const).map((s) => ({ s, list: items.filter((i) => i.status === s) }));
  const stale = tender.requirements_changed_at && tender.requirements_changed_at > check.created_at;

  // What to do next
  const next: { text: string; href?: string }[] = [];
  if (items.some((i) => i.reason_code.startsWith("document_"))) next.push({ text: t("next.documents"), href: "/app/documents" });
  if (items.some((i) => i.reason_code === "profile_incomplete")) next.push({ text: t("next.profile"), href: "/app/profile" });
  if (items.some((i) => i.reason_code.startsWith("crb_expires"))) next.push({ text: t("next.renewCrb") });
  if (check.label === "needs_partner") next.push({ text: t("next.partner") });
  if (items.some((i) => i.status === "unclear")) next.push({ text: t("next.manual") });
  if ((prepare ?? []).length) next.push({ text: t("next.prepare") });
  if (check.verdict === "yes") next.push({ text: t("next.readAll") });

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("title")} subtitle={tender.title} back={{ href: `/app/tenders/${id}`, label: t("back") }} />
      {stale && <div className="mb-3"><Notice tone="warn">{t("stale")}</Notice></div>}

      <div className={cx("rounded-2xl border-2 p-4", VERDICT_TONE[check.verdict])}>
        <div className="text-sm font-semibold uppercase tracking-wide">{t("canIBid")}</div>
        <div className="text-3xl font-extrabold">{t(`verdict.${check.verdict}` as "verdict.yes")}</div>
        <div className="mt-1 text-lg font-bold">{t(`label.${check.label}` as "label.good_fit")}</div>
        <ul className="mt-2 space-y-1 text-sm text-ink">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
        <div className="mt-3 flex flex-wrap gap-2 text-sm text-ink">
          <Badge tone="good">✓ {t("met")}: {items.filter((i) => i.status === "met").length}</Badge>
          <Badge tone="bad">✗ {t("missing")}: {items.filter((i) => i.status === "missing").length}</Badge>
          <Badge tone="warn">? {t("unclear")}: {items.filter((i) => i.status === "unclear").length}</Badge>
          {(tender.is_sample || company.is_sample) && <Badge tone="sample">{t("sample")}</Badge>}
        </div>
      </div>

      {next.length > 0 && (
        <>
          <SectionTitle>{t("whatNext")}</SectionTitle>
          <Card>
            <ol className="list-decimal space-y-1 pl-5 text-sm">
              {next.map((n) => <li key={n.text}>{n.href ? <Link href={n.href} className="font-medium text-brand underline">{n.text}</Link> : n.text}</li>)}
            </ol>
          </Card>
        </>
      )}

      {groups.map(({ s, list }) => list.length > 0 && (
        <section key={s}>
          <SectionTitle>{t(`group.${s}`)} ({list.length})</SectionTitle>
          <ul className="space-y-2">
            {list.map((i) => {
              const r = i.tender_requirements;
              return (
                <li key={i.id}>
                  <Card className="space-y-1 p-3">
                    <div className="flex items-start gap-2">
                      <Badge tone={STATUS_TONE[i.status]}>{STATUS_ICON[i.status]} {t(i.status)}</Badge>
                      <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                        {r ? t(`kind.${r.kind}` as "kind.other") : t("kind.value_limit")}
                      </span>
                      {r && !r.mandatory && <Badge>{t("optional")}</Badge>}
                    </div>
                    {r && <p className="text-sm font-medium">{locale === "sw" && r.text_sw ? r.text_sw : r.text_en}</p>}
                    <p className="text-sm">{locale === "sw" ? i.explanation_sw : i.explanation_en}</p>
                    {i.partner_could_fill && i.status !== "met" && <p className="text-xs text-muted">{t("partnerCould")}</p>}
                    {r && <Citation page={r.source_page} clause={r.source_clause} quote={r.source_quote} verified={r.citation_verified} />}
                  </Card>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      {(prepare ?? []).length > 0 && (
        <>
          <SectionTitle>{t("toPrepare")}</SectionTitle>
          <ul className="space-y-2">
            {(prepare ?? []).map((p) => (
              <li key={p.id}><Card className="space-y-1 p-3">
                <p className="text-sm">{locale === "sw" && p.text_sw ? p.text_sw : p.text_en}</p>
                <Citation page={p.source_page} clause={p.source_clause} quote={p.source_quote} verified={p.citation_verified} />
              </Card></li>
            ))}
          </ul>
        </>
      )}

      <Notice tone="neutral">
        <p className="text-xs">{t("disclaimer")}</p>
        <p className="mt-1 text-xs">{t("checkedAt", { date: fmtDate(check.created_at, locale, true), v: check.rules_version })}</p>
      </Notice>
      <form action={runCheck} className="mt-3">
        <input type="hidden" name="tender_id" value={id} />
        <SubmitButton variant="secondary" className="w-full" pendingText={t("checking")}>{t("recheck")}</SubmitButton>
      </form>
    </div>
  );
}
