import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { LangSwitch } from "@/components/LangSwitch";
import { LinkButton, Card } from "@/components/ui";
import { getSession } from "@/lib/auth";

export default async function Welcome() {
  const { user } = await getSession();
  if (user) redirect("/app");
  const t = await getTranslations("welcome");

  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-4">
      <header className="flex items-center justify-between">
        <span className="text-lg font-extrabold text-brand">Msaidizi</span>
        <LangSwitch />
      </header>
      <main className="flex-1 space-y-6 py-8">
        <div className="space-y-3">
          <h1 className="text-3xl font-extrabold leading-tight">{t("headline")}</h1>
          <p className="text-muted">{t("sub")}</p>
        </div>
        <div className="grid gap-3">
          <LinkButton href="/signup">{t("cta")}</LinkButton>
          <LinkButton href="/login" variant="secondary">{t("login")}</LinkButton>
        </div>
        <Card className="space-y-2">
          <h2 className="font-bold">{t("doesTitle")}</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            <li>{t("does1")}</li>
            <li>{t("does2")}</li>
            <li>{t("does3")}</li>
          </ul>
        </Card>
        <Card className="space-y-2">
          <h2 className="font-bold">{t("doesNotTitle")}</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            <li>{t("not1")}</li>
            <li>{t("not2")}</li>
            <li>{t("not3")}</li>
          </ul>
        </Card>
      </main>
      <footer className="py-4 text-center text-xs text-muted">{t("privacy")}</footer>
    </div>
  );
}
