import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { requireCompany } from "@/lib/auth";
import { fmtDate, isoInDays, todayDar } from "@/lib/format";
import { expiryState } from "@/lib/expiry";
import { TENDER_COLUMNS, type TenderRow } from "@/lib/tenders";
import { markNotificationsRead } from "./actions";
import { Badge, Card, Empty, LinkButton, Notice, SectionTitle } from "@/components/ui";
import { TenderCard } from "@/components/TenderCard";
import { sectionStatus } from "./profile/status";
import { SECTIONS } from "@/lib/profile";

export default async function Home({ searchParams }: PageProps<"/app">) {
  const sp = await searchParams;
  const { supabase, user, company } = await requireCompany();
  const [t, locale] = await Promise.all([getTranslations("home"), getLocale()]);
  const today = todayDar();
  const soon = isoInDays(14);

  const [{ data: docs }, { data: tenders }, { data: notes }, { data: checks }, status] = await Promise.all([
    supabase.from("company_documents").select("id,title,expiry_date").eq("company_id", company.id).not("expiry_date", "is", null),
    supabase.from("tenders").select(TENDER_COLUMNS).eq("status", "published").lte("closing_at", soon).order("closing_at").limit(5),
    supabase.from("notifications").select("id,kind,payload,created_at").eq("user_id", user.id).is("read_at", null).order("created_at", { ascending: false }).limit(10),
    supabase.from("eligibility_checks").select("id,tender_id,verdict,label,created_at,tenders(title)").eq("company_id", company.id).order("created_at", { ascending: false }).limit(30),
    sectionStatus(supabase, company),
  ]);
  const docStates = (docs ?? []).map((d) => ({ ...d, ...expiryState(d.expiry_date, today) }));
  const expired = docStates.filter((d) => d.state === "expired");
  const expSoon = docStates.filter((d) => d.state === "soon").sort((a, b) => (a.days ?? 0) - (b.days ?? 0));
  const latestChecks = (checks ?? []).filter((c, i, arr) => arr.findIndex((x) => x.tender_id === c.tender_id) === i);
  const pct = Math.round((SECTIONS.filter((s) => status[s]).length / SECTIONS.length) * 100);

  return (
    <div className="space-y-2">
      {sp.welcome && <Notice tone="good">{t("welcome")}</Notice>}
      <h1 className="text-xl font-bold">{t("title")}</h1>

      <div className="grid grid-cols-3 gap-2">
        <Link href="/app/profile"><Card className="p-3 text-center"><div className="text-2xl font-extrabold text-brand">{pct}%</div><div className="text-xs text-muted">{t("profile")}</div></Card></Link>
        <Link href="/app/documents"><Card className="p-3 text-center"><div className={`text-2xl font-extrabold ${expired.length ? "text-bad" : "text-good"}`}>{expired.length}</div><div className="text-xs text-muted">{t("expired")}</div></Card></Link>
        <Link href="/app/documents"><Card className="p-3 text-center"><div className={`text-2xl font-extrabold ${expSoon.length ? "text-warn-dark" : "text-good"}`}>{expSoon.length}</div><div className="text-xs text-muted">{t("expiring")}</div></Card></Link>
      </div>
      {pct < 100 && <LinkButton href="/app/profile" variant="secondary" className="w-full">{t("completeProfile")}</LinkButton>}

      {(notes ?? []).length > 0 && (
        <>
          <SectionTitle action={<form action={markNotificationsRead}><button className="min-h-9 text-xs font-semibold text-brand">{t("markRead")}</button></form>}>
            {t("alerts")}
          </SectionTitle>
          <ul className="space-y-2">
            {(notes ?? []).map((n) => {
              const p = n.payload as { title?: string; expiry_date?: string; days_left?: number };
              return (
                <li key={n.id}>
                  <Notice tone={n.kind === "doc_expired" ? "bad" : "warn"}>
                    {n.kind === "doc_expired"
                      ? t("noteExpired", { title: p.title ?? "", date: fmtDate(p.expiry_date, locale) })
                      : t("noteExpiring", { title: p.title ?? "", days: p.days_left ?? 0 })}
                  </Notice>
                </li>
              );
            })}
          </ul>
        </>
      )}

      {(expired.length > 0 || expSoon.length > 0) && (
        <>
          <SectionTitle>{t("docsAttention")}</SectionTitle>
          <ul className="space-y-1">
            {[...expired, ...expSoon].slice(0, 5).map((d) => (
              <li key={d.id}>
                <Link href="/app/documents" className="flex min-h-11 items-center justify-between rounded-xl bg-white px-3 text-sm">
                  <span className="truncate">{d.title}</span>
                  {d.state === "expired" ? <Badge tone="bad">{t("expiredBadge")}</Badge> : <Badge tone="warn">{t("inDays", { days: d.days ?? 0 })}</Badge>}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle action={<Link href="/app/tenders" className="text-xs font-semibold text-brand">{t("allTenders")}</Link>}>{t("closingSoon")}</SectionTitle>
      <ul className="space-y-2">
        {(tenders ?? []).length === 0 && <Empty>{t("noClosing")}</Empty>}
        {((tenders ?? []) as unknown as TenderRow[]).map((x) => <li key={x.id}><TenderCard t={x} href={`/app/tenders/${x.id}`} /></li>)}
      </ul>

      {latestChecks.length > 0 && (
        <>
          <SectionTitle>{t("recentChecks")}</SectionTitle>
          <ul className="space-y-1">
            {latestChecks.map((c) => (
              <li key={c.id}>
                <Link href={`/app/tenders/${c.tender_id}/check`} className="flex min-h-11 items-center justify-between gap-2 rounded-xl bg-white px-3 text-sm">
                  <span className="truncate">{(c.tenders as unknown as { title: string } | null)?.title}</span>
                  <Badge tone={c.verdict === "yes" ? "good" : c.verdict === "no" ? "bad" : "warn"}>{t(`label.${c.label}` as "label.good_fit")}</Badge>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
