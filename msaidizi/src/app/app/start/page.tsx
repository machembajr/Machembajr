import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { getMyCompany } from "@/lib/auth";
import { createCompany } from "../actions";
import { Card, Field, Input, Notice, PageHeader, Select } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { REGIONS } from "@/lib/profile";

export default async function StartPage({ searchParams }: PageProps<"/app/start">) {
  if (await getMyCompany()) redirect("/app");
  const sp = await searchParams;
  const t = await getTranslations("start");
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {sp.error && <Notice tone="bad">{t("error")}</Notice>}
      <Card>
        <form action={createCompany} className="space-y-3">
          <Field label={t("name")}>
            <Input name="name" required minLength={2} autoComplete="organization" />
          </Field>
          <Field label={t("region")}>
            <Select name="region" defaultValue="Dar es Salaam">
              {REGIONS.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </Field>
          <Field label={t("referral")}>
            <Select name="referral_source" defaultValue="">
              <option value="">–</option>
              {(["friend", "association", "crb_training", "social_media", "bank", "other"] as const).map((r) => (
                <option key={r} value={r}>{t(`referrals.${r}`)}</option>
              ))}
            </Select>
          </Field>
          <SubmitButton className="w-full">{t("submit")}</SubmitButton>
        </form>
      </Card>
    </div>
  );
}
