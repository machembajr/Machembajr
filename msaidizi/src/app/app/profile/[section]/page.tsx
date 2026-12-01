import Link from "next/link";
import { notFound } from "next/navigation";
import { getLocale, getTranslations } from "next-intl/server";
import { requireCompany } from "@/lib/auth";
import { LISTS, REGIONS, SECTION_LISTS, SECTIONS, SPECIAL_GROUPS, type FieldDef, type Section } from "@/lib/profile";
import { fmtDate, roman, tzs } from "@/lib/format";
import { addListRow, deleteListRow, updateListRow, finishWizardStep, updateBasics, updateLegal } from "../../actions";
import { Button, Card, Field, Input, LinkButton, Notice, PageHeader, Select, SectionTitle } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { MoneyInput } from "@/components/MoneyInput";

type T = Awaited<ReturnType<typeof getTranslations<"profile">>>;

function FieldInput({ f, t, value }: { f: FieldDef; t: T; value?: unknown }) {
  const common = { name: f.name, required: f.required };
  const dv = value === null || value === undefined ? "" : String(value);
  switch (f.type) {
    case "select":
      return (
        <Select {...common} defaultValue={dv}>
          {!f.required && <option value="">–</option>}
          {f.required && <option value="" disabled>{t("choose")}</option>}
          {f.options!.map((o) => <option key={o} value={o}>{t(`options.${f.optionSet}.${o}` as "options.ownership.owned")}</option>)}
        </Select>
      );
    case "class":
      return (
        <Select {...common} defaultValue={dv}>
          <option value="" disabled>{t("choose")}</option>
          {[1, 2, 3, 4, 5, 6, 7].map((c) => <option key={c} value={c}>{t("classN", { c: roman(c) })}</option>)}
        </Select>
      );
    case "date":
      return <Input {...common} type="date" defaultValue={dv} />;
    case "int":
    case "year":
      return <Input {...common} type="number" inputMode="numeric" min={f.type === "year" ? 1990 : 0} max={f.type === "year" ? 2100 : undefined} defaultValue={dv} />;
    case "money":
      return <MoneyInput {...common} defaultValue={dv || null} />;
    default:
      return <Input {...common} maxLength={300} defaultValue={dv} />;
  }
}

function fmtValue(f: FieldDef, v: unknown, t: T, locale: string): string | null {
  if (v === null || v === undefined || v === "") return null;
  switch (f.type) {
    case "select": return t(`options.${f.optionSet}.${v}` as "options.ownership.owned");
    case "class": return t("classN", { c: roman(Number(v)) });
    case "money": return tzs(v as number);
    case "date": return fmtDate(String(v), locale);
    default: return String(v);
  }
}

export default async function SectionPage({ params, searchParams }: PageProps<"/app/profile/[section]">) {
  const { section } = await params;
  if (!SECTIONS.includes(section as Section)) notFound();
  const s = section as Section;
  const sp = await searchParams;
  const wizard = sp.wizard === "1";
  const { supabase, company } = await requireCompany();
  const [t, locale] = await Promise.all([getTranslations("profile"), getLocale()]);
  const step = SECTIONS.indexOf(s) + 1;

  const lists = SECTION_LISTS[s] ?? [];
  const rows = await Promise.all(
    lists.map(async (k) => {
      const def = LISTS[k];
      const { data } = await supabase.from(def.table).select("*").eq("company_id", company.id)
        .order(def.order.column, { ascending: def.order.ascending, nullsFirst: false });
      return { def, data: (data ?? []) as Record<string, unknown>[] };
    }),
  );

  const errorText =
    sp.error === "field" ? t("errors.field", { field: t(`fields.${sp.field}` as "fields.name") })
    : sp.error === "duplicate" ? t("errors.duplicate")
    : sp.error ? t("errors.failed") : null;

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        title={t(`sections.${s}.title`)}
        subtitle={wizard ? t("step", { step, total: SECTIONS.length }) : t(`sections.${s}.hint`)}
        back={wizard ? undefined : { href: "/app/profile", label: t("title") }}
      />
      {wizard && (
        <div className="mb-4 flex gap-1" aria-hidden>
          {SECTIONS.map((x, i) => <div key={x} className={`h-1.5 flex-1 rounded-full ${i < step ? "bg-brand" : "bg-line"}`} />)}
        </div>
      )}
      {sp.saved && <div className="mb-3"><Notice tone="good">{t("saved")}</Notice></div>}
      {errorText && <div className="mb-3"><Notice tone="bad">{errorText}</Notice></div>}

      {s === "basics" && (
        <Card>
          <form action={updateBasics} className="space-y-3">
            {wizard && <input type="hidden" name="wizard" value="1" />}
            <Field label={t("fields.name")}><Input name="name" defaultValue={company.name} required /></Field>
            <Field label={t("fields.brela_reg_no")}><Input name="brela_reg_no" defaultValue={company.brela_reg_no ?? ""} /></Field>
            <Field label={t("fields.tin")}><Input name="tin" defaultValue={company.tin ?? ""} inputMode="numeric" /></Field>
            <Field label={t("fields.vat_no")}><Input name="vat_no" defaultValue={company.vat_no ?? ""} /></Field>
            <Field label={t("fields.region")}>
              <Select name="region" defaultValue={company.region ?? "Dar es Salaam"}>
                {REGIONS.map((r) => <option key={r}>{r}</option>)}
              </Select>
            </Field>
            <Field label={t("fields.district")}><Input name="district" defaultValue={company.district ?? ""} /></Field>
            <Field label={t("fields.address")}><Input name="address" defaultValue={company.address ?? ""} /></Field>
            <SubmitButton className="w-full">{wizard ? t("saveNext") : t("save")}</SubmitButton>
          </form>
        </Card>
      )}

      {s === "legal" && (
        <div className="space-y-4">
          <Card>
            <form action={updateLegal} className="space-y-3">
              {wizard && <input type="hidden" name="wizard" value="1" />}
              <Field label={t("fields.special_group")} hint={t("specialGroupHint")}>
                <Select name="special_group" defaultValue={company.special_group}>
                  {SPECIAL_GROUPS.map((g) => <option key={g} value={g}>{t(`options.specialGroup.${g}`)}</option>)}
                </Select>
              </Field>
              <SubmitButton className="w-full">{wizard ? t("saveNext") : t("save")}</SubmitButton>
            </form>
          </Card>
          <Notice tone="info">
            {t("legalDocs")}{" "}
            <Link href="/app/documents" className="font-semibold underline">{t("openVault")}</Link>
          </Notice>
        </div>
      )}

      {rows.map(({ def, data }) => (
        <section key={def.key}>
          {rows.length > 1 && <SectionTitle>{t(`lists.${def.key}` as "lists.crb")}</SectionTitle>}
          <ul className="mb-3 space-y-2">
            {data.map((r) => (
              <li key={String(r.id)}>
                <Card className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold">{fmtValue(def.fields.find((f) => f.name === def.titleField)!, r[def.titleField], t, locale)}</div>
                    {r.is_sample === true && <span className="rounded-full bg-sample px-2 text-xs font-semibold text-sample-ink">{t("sampleRow")}</span>}
                  </div>
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                    {def.fields.filter((f) => f.name !== def.titleField).map((f) => {
                      const v = fmtValue(f, r[f.name], t, locale);
                      return v ? (
                        <div key={f.name} className="contents">
                          <dt className="text-muted">{t(`fields.${f.name}` as "fields.name")}</dt>
                          <dd>{v}</dd>
                        </div>
                      ) : null;
                    })}
                  </dl>
                  <div className="flex items-start justify-between gap-2 border-t border-line pt-1">
                    <details className="flex-1">
                      <summary className="inline-flex min-h-9 items-center text-sm font-semibold text-brand">✎ {t("edit")}</summary>
                      <form action={updateListRow} className="mt-2 space-y-3">
                        <input type="hidden" name="list" value={def.key} />
                        <input type="hidden" name="id" value={String(r.id)} />
                        {wizard && <input type="hidden" name="wizard" value="1" />}
                        {def.fields.map((f) => (
                          <Field key={f.name} label={t(`fields.${f.name}` as "fields.name") + (f.required ? " *" : "")}>
                            <FieldInput f={f} t={t} value={r[f.name]} />
                          </Field>
                        ))}
                        <SubmitButton className="w-full">{t("saveChanges")}</SubmitButton>
                      </form>
                    </details>
                    <form action={deleteListRow}>
                      <input type="hidden" name="list" value={def.key} />
                      <input type="hidden" name="id" value={String(r.id)} />
                      {wizard && <input type="hidden" name="wizard" value="1" />}
                      <button className="min-h-9 text-sm font-medium text-bad">{t("delete")}</button>
                    </form>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          <details open={data.length === 0} className="mb-4 rounded-2xl border border-line bg-white p-4">
            <summary className="font-semibold text-brand">+ {t(`add.${def.key}` as "add.crb")}</summary>
            <form action={addListRow} className="mt-3 space-y-3">
              <input type="hidden" name="list" value={def.key} />
              {wizard && <input type="hidden" name="wizard" value="1" />}
              {def.fields.map((f) => (
                <Field key={f.name} label={t(`fields.${f.name}` as "fields.name") + (f.required ? " *" : "")}
                  hint={f.type === "money" ? t("moneyHint") : undefined}>
                  <FieldInput f={f} t={t} />
                </Field>
              ))}
              <SubmitButton className="w-full">{t("add.save")}</SubmitButton>
            </form>
          </details>
        </section>
      ))}

      {wizard && lists.length > 0 && (
        <form action={finishWizardStep} className="mt-4">
          <input type="hidden" name="section" value={s} />
          <Button type="submit" className="w-full">{step === SECTIONS.length ? t("finish") : t("next")}</Button>
        </form>
      )}
      {wizard && (
        <div className="mt-3 text-center">
          <LinkButton href="/app" variant="ghost">{t("later")}</LinkButton>
        </div>
      )}
    </div>
  );
}
