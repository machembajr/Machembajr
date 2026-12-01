import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { requireCompany } from "@/lib/auth";
import { SECTIONS } from "@/lib/profile";
import { Badge, Card, PageHeader } from "@/components/ui";
import { sectionStatus } from "./status";

export default async function ProfilePage() {
  const { supabase, company } = await requireCompany();
  const t = await getTranslations("profile");
  const status = await sectionStatus(supabase, company);
  const done = SECTIONS.filter((s) => status[s]).length;
  const pct = Math.round((done / SECTIONS.length) * 100);

  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("completeness", { pct })} />
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-line" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full bg-brand" style={{ width: `${pct}%` }} />
      </div>
      <ul className="space-y-2">
        {SECTIONS.map((s) => (
          <li key={s}>
            <Link href={`/app/profile/${s}`}>
              <Card className="flex items-center justify-between gap-3 hover:border-brand">
                <div>
                  <div className="font-semibold">{t(`sections.${s}.title`)}</div>
                  <div className="text-sm text-muted">{t(`sections.${s}.hint`)}</div>
                </div>
                {status[s] ? <Badge tone="good">{t("done")}</Badge> : <Badge tone="warn">{t("todo")}</Badge>}
              </Card>
            </Link>
          </li>
        ))}
      </ul>
      <form action="/auth/signout" method="post" className="mt-8">
        <button className="min-h-11 w-full rounded-xl border border-line bg-white text-sm font-semibold text-muted">{t("signOut")}</button>
      </form>
    </div>
  );
}
