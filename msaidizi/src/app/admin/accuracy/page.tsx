import { requireStaff } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { Card, Empty, PageHeader, SectionTitle } from "@/components/ui";

export default async function Accuracy() {
  const { supabase } = await requireStaff();
  const [{ data: runs }, { data: reqs }] = await Promise.all([
    supabase.from("extraction_runs").select("id,tender_id,model,prompt_version,status,started_at,tenders(title,is_sample)").order("started_at", { ascending: false }).limit(100),
    supabase.from("tender_requirements").select("extraction_run_id,review_status,citation_verified,tender_id"),
  ]);
  const rows = (runs ?? []).map((r) => {
    const mine = (reqs ?? []).filter((q) => q.extraction_run_id === r.id);
    const reviewed = mine.filter((q) => q.review_status !== "ai_draft");
    const approved = reviewed.filter((q) => q.review_status === "approved").length;
    const edited = reviewed.filter((q) => q.review_status === "edited").length;
    const rejected = reviewed.filter((q) => q.review_status === "rejected").length;
    const added = (reqs ?? []).filter((q) => q.tender_id === r.tender_id && q.review_status === "added_by_expert").length;
    const verified = mine.filter((q) => q.citation_verified).length;
    return { r, total: mine.length, reviewed: reviewed.length, approved, edited, rejected, added, verified };
  });
  const byPrompt = new Map<string, { total: number; approved: number; reviewed: number }>();
  for (const x of rows) {
    const k = `${x.r.prompt_version} · ${x.r.model}`;
    const a = byPrompt.get(k) ?? { total: 0, approved: 0, reviewed: 0 };
    a.total += x.total; a.approved += x.approved; a.reviewed += x.reviewed;
    byPrompt.set(k, a);
  }
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");

  return (
    <div>
      <PageHeader title="Extraction accuracy" subtitle="How often the expert accepts AI output unchanged. Compare prompt versions before changing the model or prompt." />
      <SectionTitle>By prompt version</SectionTitle>
      {byPrompt.size === 0 ? <Empty>No AI runs yet.</Empty> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="bg-paper text-xs text-muted"><tr><th className="p-2">Prompt · model</th><th>Items</th><th>Reviewed</th><th>Accepted unchanged</th></tr></thead>
            <tbody>{[...byPrompt].map(([k, a]) => (
              <tr key={k} className="border-t border-line"><td className="p-2">{k}</td><td>{a.total}</td><td>{a.reviewed}</td><td>{pct(a.approved, a.reviewed)}</td></tr>
            ))}</tbody>
          </table>
        </Card>
      )}
      <SectionTitle>Runs</SectionTitle>
      {rows.length === 0 ? <Empty>No runs.</Empty> : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-left text-xs">
            <thead className="bg-paper text-muted"><tr><th className="p-2">Tender</th><th>When</th><th>Status</th><th>Items</th><th>Citations ✓</th><th>Approved</th><th>Edited</th><th>Rejected</th><th>Added by expert</th></tr></thead>
            <tbody>{rows.map((x) => (
              <tr key={x.r.id} className="border-t border-line">
                <td className="p-2">{(x.r.tenders as unknown as { title: string } | null)?.title}</td>
                <td>{fmtDate(x.r.started_at, "en", true)}</td><td>{x.r.status}</td><td>{x.total}</td>
                <td>{pct(x.verified, x.total)}</td><td>{x.approved}</td><td>{x.edited}</td><td>{x.rejected}</td><td>{x.added}</td>
              </tr>
            ))}</tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
