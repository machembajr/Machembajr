import { getTranslations } from "next-intl/server";
import { Badge } from "./ui";

export async function Citation({ page, clause, quote, verified }: { page: number | null; clause: string | null; quote: string | null; verified: boolean }) {
  const t = await getTranslations("citation");
  if (!page && !quote) return <span className="text-xs text-muted">{t("none")}</span>;
  return (
    <details className="group text-xs">
      <summary className="inline-flex min-h-8 items-center gap-1 font-medium text-brand">
        {t("source")}: {page ? t("page", { page }) : "–"}{clause ? ` · ${clause}` : ""}
        {!verified && <Badge tone="warn" className="ml-1">{t("unverified")}</Badge>}
      </summary>
      {quote && <blockquote className="mt-1 rounded-lg border-l-4 border-brand/40 bg-paper p-2 italic text-ink">“{quote}”</blockquote>}
    </details>
  );
}
