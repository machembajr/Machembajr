import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { getMyCompany, getStaffRole, requireUser } from "@/lib/auth";
import { LangSwitch } from "@/components/LangSwitch";
import { SampleBadge } from "@/components/SampleBadge";
import { BottomNav } from "@/components/BottomNav";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  await requireUser();
  const [company, role, t] = await Promise.all([getMyCompany(), getStaffRole(), getTranslations("nav")]);

  return (
    <div className="mx-auto min-h-dvh max-w-2xl pb-24">
      <header className="sticky top-0 z-10 border-b border-line bg-paper/95 px-4 py-2 backdrop-blur">
        <div className="flex items-center justify-between gap-2">
          <Link href="/app" className="text-lg font-extrabold text-brand">Msaidizi</Link>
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
      </header>
      <main className="px-4 py-4">{children}</main>
      {company && <BottomNav labels={{ home: t("home"), tenders: t("tenders"), documents: t("documents"), profile: t("profile") }} />}
    </div>
  );
}
