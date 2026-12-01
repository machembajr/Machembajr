import Link from "next/link";
import { requireStaff } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { Badge, Card, Empty, LinkButton, PageHeader, cx } from "@/components/ui";

const TABS = ["draft", "extracting", "needs_review", "published", "closed", "cancelled"] as const;
const LABEL: Record<string, string> = {
  draft: "Draft", extracting: "Extracting", needs_review: "Needs review", published: "Published", closed: "Closed", cancelled: "Cancelled",
};

export default async function Queue({ searchParams }: PageProps<"/admin">) {
  const sp = await searchParams;
  const status = (TABS as readonly string[]).includes(String(sp.status)) ? String(sp.status) : "needs_review";
  const { supabase } = await requireStaff();
  const [{ data: all }, { data: tenders }] = await Promise.all([
    supabase.from("tenders").select("status"),
    supabase.from("tenders").select("id,title,ref_no,closing_at,created_at,is_sample,requirements_changed_at,buyers(name),tender_requirements(review_status)")
      .eq("status", status).order("created_at", { ascending: false }),
  ]);
  const counts = Object.fromEntries(TABS.map((t) => [t, (all ?? []).filter((x) => x.status === t).length]));

  return (
    <div>
      <PageHeader title="Tender queue" action={<LinkButton href="/admin/tenders/new">+ New tender</LinkButton>} />
      <div className="mb-4 flex gap-1 overflow-x-auto">
        {TABS.map((t) => (
          <Link key={t} href={`/admin?status=${t}`}
            className={cx("whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-medium", t === status ? "border-brand bg-brand text-white" : "border-line bg-white")}>
            {LABEL[t]} ({counts[t]})
          </Link>
        ))}
      </div>
      <ul className="grid gap-2 md:grid-cols-2">
        {(tenders ?? []).length === 0 && <li className="md:col-span-2"><Empty>No tenders in this state.</Empty></li>}
        {(tenders ?? []).map((t) => {
          const reqs = (t.tender_requirements ?? []) as { review_status: string }[];
          const drafts = reqs.filter((r) => r.review_status === "ai_draft").length;
          const ok = reqs.filter((r) => ["approved", "edited", "added_by_expert"].includes(r.review_status)).length;
          return (
            <li key={t.id}>
              <Link href={`/admin/tenders/${t.id}`}>
                <Card className="space-y-1 hover:border-brand">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {t.is_sample && <Badge tone="sample">SAMPLE</Badge>}
                    {drafts > 0 && <Badge tone="warn">{drafts} to review</Badge>}
                    <Badge tone="good">{ok} approved</Badge>
                    {t.requirements_changed_at && <Badge tone="info">changed {fmtDate(t.requirements_changed_at, "en")}</Badge>}
                  </div>
                  <div className="font-semibold">{t.title}</div>
                  <div className="text-sm text-muted">
                    {(t.buyers as unknown as { name: string } | null)?.name ?? "No buyer"} · {t.ref_no ?? "no ref"} · closes {fmtDate(t.closing_at, "en", true)}
                  </div>
                </Card>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
