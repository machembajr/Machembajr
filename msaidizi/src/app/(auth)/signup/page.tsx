import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { signUp } from "../actions";
import { Card, Field, Input, Notice, Select } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

export default async function SignupPage({ searchParams }: PageProps<"/signup">) {
  const sp = await searchParams;
  const t = await getTranslations("auth");
  const locale = await getLocale();
  const error = typeof sp.error === "string" ? sp.error : null;

  if (sp.check) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-bold">{t("checkEmailTitle")}</h1>
        <Notice tone="good">{t("checkEmail")}</Notice>
        <Link href="/login" className="font-semibold text-brand">{t("login")}</Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">{t("signupTitle")}</h1>
      {error && <Notice tone="bad">{t(`errors.${error}` as "errors.invalid")}</Notice>}
      <Card>
        <form action={signUp} className="space-y-3">
          <Field label={t("fullName")}>
            <Input name="full_name" autoComplete="name" required />
          </Field>
          <Field label={t("email")}>
            <Input name="email" type="email" autoComplete="email" inputMode="email" required />
          </Field>
          <Field label={t("password")} hint={t("passwordHint")}>
            <Input name="password" type="password" autoComplete="new-password" minLength={8} required />
          </Field>
          <Field label={t("language")}>
            <Select name="preferred_language" defaultValue={locale}>
              <option value="sw">Kiswahili</option>
              <option value="en">English</option>
            </Select>
          </Field>
          <label className="flex items-start gap-3 rounded-xl bg-paper p-3 text-sm">
            <input type="checkbox" name="accept" className="mt-1 size-5 accent-brand" required />
            <span>{t("accept")}</span>
          </label>
          <SubmitButton className="w-full" pendingText={t("wait")}>{t("signup")}</SubmitButton>
        </form>
      </Card>
      <p className="text-center text-sm text-muted">
        {t("haveAccount")} <Link href="/login" className="font-semibold text-brand">{t("login")}</Link>
      </p>
    </div>
  );
}
