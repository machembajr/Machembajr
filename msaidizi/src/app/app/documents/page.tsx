import { getLocale, getTranslations } from "next-intl/server";
import { requireCompany } from "@/lib/auth";
import { fmtDate, todayDar } from "@/lib/format";
import { expiryState } from "@/lib/expiry";
import { deleteDocument } from "../actions";
import { Badge, Card, Empty, Notice, PageHeader } from "@/components/ui";
import { DocUpload, type DocLabels } from "@/components/DocUpload";

export default async function DocumentsPage({ searchParams }: PageProps<"/app/documents">) {
  const sp = await searchParams;
  const { supabase, company } = await requireCompany();
  const [t, locale] = await Promise.all([getTranslations("documents"), getLocale()]);
  const [{ data: docs }, { data: types }] = await Promise.all([
    supabase.from("company_documents").select("id,document_type_code,title,storage_path,issue_date,expiry_date,is_sample")
      .eq("company_id", company.id).order("expiry_date", { ascending: true, nullsFirst: false }),
    supabase.from("document_types").select("code,name_en,name_sw,has_expiry,default_validity_months").order("sort_order"),
  ]);
  const typeName = (code: string) => {
    const ty = types?.find((x) => x.code === code);
    return ty ? (locale === "sw" ? ty.name_sw : ty.name_en) : code;
  };
  const today = todayDar();
  const typeOptions = (types ?? []).map((x) => ({ code: x.code, name: locale === "sw" ? x.name_sw : x.name_en, hasExpiry: x.has_expiry }));
  const labels: DocLabels = {
    add: t("add"), type: t("type"), title: t("docTitle"), file: t("file"), fileHint: t("fileHint"),
    issue: t("issue"), expiry: t("expiry"), save: t("save"), saving: t("saving"),
    errTooBig: t("errors.tooBig"), errType: t("errors.type"), errUpload: t("errors.upload"),
    errInvalid: t("errors.invalid"), errDates: t("errors.dates"), done: t("added"), choose: t("choose"),
  };
  const editLabels: DocLabels = { ...labels, save: t("saveChanges"), done: t("changesSaved"), fileHint: t("replaceHint") };

  return (
    <div>
      <PageHeader title={t("title")} subtitle={t("subtitle")} />
      {sp.deleted && <div className="mb-3"><Notice tone="good">{t("deleted")}</Notice></div>}
      <DocUpload companyId={company.id} types={typeOptions} labels={labels} />
      <ul className="mt-4 grid items-start gap-2 md:grid-cols-2">
        {(docs ?? []).length === 0 && <li className="md:col-span-2"><Empty>{t("empty")}</Empty></li>}
        {(docs ?? []).map((d) => {
          const e = expiryState(d.expiry_date, today);
          return (
            <li key={d.id}>
              <Card className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold">{d.title}</div>
                    <div className="text-sm text-muted">{typeName(d.document_type_code)}</div>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    {e.state === "expired" && <Badge tone="bad">{t("expired")}</Badge>}
                    {e.state === "soon" && <Badge tone="warn">{t("expiresIn", { days: e.days ?? 0 })}</Badge>}
                    {e.state === "valid" && <Badge tone="good">{t("valid")}</Badge>}
                    {e.state === "none" && <Badge>{t("noExpiry")}</Badge>}
                    {d.is_sample && <Badge tone="sample">{t("sample")}</Badge>}
                  </div>
                </div>
                <div className="text-sm text-muted">
                  {d.issue_date && <span>{t("issued")}: {fmtDate(d.issue_date, locale)} · </span>}
                  {d.expiry_date && <span>{t("expires")}: {fmtDate(d.expiry_date, locale)}</span>}
                </div>
                <div className="flex items-center justify-between">
                  {d.storage_path ? (
                    <a href={`/app/documents/${d.id}/open`} target="_blank" rel="noopener" className="inline-flex min-h-9 items-center text-sm font-semibold text-brand">{t("open")}</a>
                  ) : <span className="text-xs text-muted">{t("noFile")}</span>}
                  <form action={deleteDocument}>
                    <input type="hidden" name="id" value={d.id} />
                    <button className="min-h-9 text-sm font-medium text-bad">{t("delete")}</button>
                  </form>
                </div>
                <div className="border-t border-line pt-1">
                  <DocUpload
                    companyId={company.id}
                    types={typeOptions}
                    labels={editLabels}
                    summary={`✎ ${t("edit")}`}
                    existing={{ id: d.id, document_type_code: d.document_type_code, title: d.title, issue_date: d.issue_date, expiry_date: d.expiry_date, hasFile: !!d.storage_path }}
                  />
                </div>
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
