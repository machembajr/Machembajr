import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { Badge, Card } from "./ui";
import { daysUntil, fmtDate, roman, tzsShort } from "@/lib/format";
import type { TenderRow } from "@/lib/tenders";

export async function TenderCard({ t: tender, href }: { t: TenderRow; href: string }) {
  const [t, locale] = await Promise.all([getTranslations("tenders"), getLocale()]);
  const days = daysUntil(tender.closing_at);
  const value = tzsShort(tender.estimated_value_tzs);
  return (
    <Link href={href} className="block">
      <Card className="space-y-2 hover:border-brand">
        <div className="flex flex-wrap items-center gap-1.5">
          {tender.status === "published" && <Badge tone="info">✓ {t("verified")}</Badge>}
          {tender.status === "closed" && <Badge>{t("closed")}</Badge>}
          {days !== null && tender.status === "published" && (
            <Badge tone={days <= 3 ? "bad" : days <= 10 ? "warn" : "neutral"}>{t("daysLeft", { days: Math.max(days, 0) })}</Badge>
          )}
          {tender.is_sample && <Badge tone="sample">{t("sample")}</Badge>}
        </div>
        <div className="font-semibold leading-snug">{tender.title}</div>
        <div className="text-sm text-muted">{tender.buyers?.name ?? "–"} · {tender.region ?? "–"}</div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <span>{value ?? <em className="text-muted">{t("valueNotStated")}</em>}</span>
          {tender.crb_class_required && (
            <span>{t("classReq", { c: roman(tender.crb_class_required), cat: tender.crb_category_required ? t(`cat.${tender.crb_category_required}` as "cat.building") : "" })}</span>
          )}
          <span className="text-muted">{t("closes")}: {fmtDate(tender.closing_at, locale, true)}</span>
        </div>
      </Card>
    </Link>
  );
}
