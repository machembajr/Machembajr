import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getMyCompany, getStaffRole, requireUser } from "@/lib/auth";
import { LangSwitch } from "@/components/LangSwitch";
import { SampleBadge } from "@/components/SampleBadge";
import { BottomNav, TopNav } from "@/components/BottomNav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const [company, role, t] = await Promise.all([getMyCompany(), getStaffRole(), getTranslations("nav")]);

  return (
    <div className="min-h-dvh pb-24 md:pb-10">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 backdrop-blur">
        <div className="mx-auto max-w-6xl px-4 py-2 md:px-6">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-6">
            <Link href="/app" className="text-lg font-extrabold text-brand">Msaidizi</Link>
            {company && <TopNav labels={{ home: t("home"), tenders: t("tenders"), documents: t("documents"), profile: t("profile") }} />}
          </div>
          <div className="flex items-center gap-2">
            {role && <Link href="/admin" className="text-xs font-semibold text-brand underline">{t("admin")}</Link>}
            <LangSwitch />
          </div>
        </div>
        {company && (
          <div className="mt-1 flex items-center gap-2 text-sm text-muted">
            <span className="truncate">{company.name}</span>
            <SampleBadge show={company.is_sample} />
          </div>
        )}
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-4 md:px-6 md:py-6">{children}</main>
      {company && <BottomNav labels={{ home: t("home"), tenders: t("tenders"), documents: t("documents"), profile: t("profile") }} />}
    </div>
  );
}
