import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { signIn, sendMagicLink } from "../actions";
import { Card, Field, Input, Notice } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  const sp = await searchParams;
  const t = await getTranslations("auth");
  const error = typeof sp.error === "string" ? sp.error : null;
  const next = typeof sp.next === "string" ? sp.next : "/app";

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("loginTitle")}</h1>
      {error && <Notice tone="bad">{t(`errors.${error}` as "errors.invalid")}</Notice>}
      {sp.sent && <Notice tone="good">{t("magicSent")}</Notice>}
      <Card>
        <form action={signIn} className="space-y-3">
          <input type="hidden" name="next" value={next} />
          <Field label={t("email")}>
            <Input name="email" type="email" autoComplete="email" inputMode="email" required />
          </Field>
          <Field label={t("password")}>
            <Input name="password" type="password" autoComplete="current-password" required />
          </Field>
          <SubmitButton className="w-full" pendingText={t("wait")}>{t("login")}</SubmitButton>
        </form>
      </Card>
      <details className="rounded-2xl border border-line bg-white p-4">
        <summary className="text-sm font-semibold text-brand">{t("magicTitle")}</summary>
        <form action={sendMagicLink} className="mt-3 space-y-3">
          <Field label={t("email")}>
            <Input name="email" type="email" autoComplete="email" inputMode="email" required />
          </Field>
          <SubmitButton variant="secondary" className="w-full" pendingText={t("wait")}>{t("magicSend")}</SubmitButton>
        </form>
      </details>
      <p className="text-center text-sm text-muted">
        {t("noAccount")} <Link href="/signup" className="font-semibold text-brand">{t("signup")}</Link>
      </p>
    </div>
  );
}
