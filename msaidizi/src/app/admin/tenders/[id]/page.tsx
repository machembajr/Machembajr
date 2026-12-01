import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { locateQuote, REQ_KINDS, type ReqKind } from "@/lib/admin-params";
import { aiConfigured } from "@/lib/extraction/claude";
import { KIND_ORDER } from "@/lib/tenders";
import { applyFacts, approveVerified, publishTender, reviewRequirement, runExtraction, unpublishTender, updateTender } from "../../actions";
import { Badge, Button, Card, Notice, PageHeader, SectionTitle, type Tone } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { TenderFileUpload } from "@/components/TenderFileUpload";
import { TenderForm } from "../../TenderForm";
import { RequirementForm } from "../../RequirementForm";

// AI extraction runs as a server action on this page; allow up to 5 minutes on Vercel.
export const maxDuration = 300;

const REVIEW_TONE: Record<string, Tone> = { ai_draft: "warn", approved: "good", edited: "good", added_by_expert: "info", rejected: "bad" };
const PUBLISH_PROBLEMS: Record<string, string> = {
  closing: "Set the closing date and time.",
  past: "The closing date is in the past.",
  buyer: "Choose the buyer.",
  drafts: "Review every AI draft requirement (approve, edit or reject).",
  none: "At least one approved requirement is needed.",
};

type Fact = { field: string; value: string; page: number | null; clause: string | null; quote: string; verified: boolean; note: string | null };

export default async function AdminTender({ params, searchParams }: PageProps<"/admin/tenders/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  const { supabase } = await requireStaff();

  const { data: tender } = await supabase.from("tenders").select("*").eq("id", id).maybeSingle();
  if (!tender) notFound();
  const [{ data: buyers }, { data: files }, { data: reqs }, { data: runs }] = await Promise.all([
    supabase.from("buyers").select("id,name").order("name"),
    supabase.from("tender_files").select("id,file_name,version,is_addendum,page_count,created_at").eq("tender_id", id).order("version"),
    supabase.from("tender_requirements").select("*").eq("tender_id", id).order("created_at"),
    supabase.from("extraction_runs").select("id,model,prompt_version,input_mode,status,error,tokens_in,tokens_out,started_at,raw_output,tender_file_ids")
      .eq("tender_id", id).order("started_at", { ascending: false }).limit(5),
  ]);
  const fileIds = (files ?? []).map((f) => f.id);
  const { data: pages } = fileIds.length
    ? await supabase.from("tender_pages").select("tender_file_id,page_no,text").in("tender_file_id", fileIds)
    : { data: [] as { tender_file_id: string; page_no: number; text: string }[] };
  const pageText = (fileId: string | null, n: number | null) =>
    (pages ?? []).find((p) => p.tender_file_id === fileId && p.page_no === n)?.text ?? null;

  const sorted = [...(reqs ?? [])].sort((a, b) =>
    (a.review_status === "ai_draft" ? 0 : 1) - (b.review_status === "ai_draft" ? 0 : 1) ||
    KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  const drafts = (reqs ?? []).filter((r) => r.review_status === "ai_draft").length;
  const easyDrafts = (reqs ?? []).filter((r) => r.review_status === "ai_draft" && r.citation_verified && r.confidence === "high").length;
  const latestRun = runs?.[0];
  const facts = ((latestRun?.raw_output as { facts?: Fact[] } | null)?.facts ?? []);
  const notFoundList = ((latestRun?.raw_output as { not_found?: string[] } | null)?.not_found ?? []);
  const addKind = (REQ_KINDS as readonly string[]).includes(String(sp.addkind)) ? (String(sp.addkind) as ReqKind) : "document";
  const problems = typeof sp.publish === "string" ? sp.publish.split(",") : [];

  return (
    <div>
      <PageHeader
        title={tender.title}
        back={{ href: `/admin?status=${tender.status}`, label: "Queue" }}
        subtitle={<span className="flex flex-wrap gap-1.5 pt-1">
          <Badge tone="info">{tender.status}</Badge>
          {tender.is_sample && <Badge tone="sample">SAMPLE</Badge>}
          {drafts > 0 && <Badge tone="warn">{drafts} AI drafts to review</Badge>}
        </span>}
      />

      <div className="mb-3 space-y-2">
        {sp.created && <Notice tone="good">Draft created. Upload the tender PDF next.</Notice>}
        {sp.saved && <Notice tone="good">Saved.</Notice>}
        {sp.extracted && <Notice tone="good">AI extraction finished. Review each item below.</Notice>}
        {sp.error === "extract" && <Notice tone="bad">Extraction failed: {String(sp.msg ?? "")}</Notice>}
        {sp.error && sp.error !== "extract" && <Notice tone="bad">Something went wrong ({String(sp.error)}).</Notice>}
        {sp.applied && <Notice tone="good">{String(sp.applied)} verified facts applied to the tender. Check the details below.</Notice>}
        {sp.reqsaved && <Notice tone="good">Requirement saved. Citation verified against the PDF text.</Notice>}
        {sp.requnverified && <Notice tone="warn">Requirement saved, but the quote was not found on that page. It shows as unverified.</Notice>}
        {sp.bulk && <Notice tone="good">{String(sp.bulk)} verified, high-confidence items approved. Check the remaining drafts one by one.</Notice>}
        {sp.published && <Notice tone="good">Published. Companies can now see this tender.</Notice>}
        {problems.length > 0 && <Notice tone="bad"><strong>Cannot publish yet:</strong><ul className="list-disc pl-5">{problems.map((p) => <li key={p}>{PUBLISH_PROBLEMS[p] ?? p}</li>)}</ul></Notice>}
      </div>

      <Card className="flex flex-wrap items-center gap-2">
        {tender.status !== "published" ? (
          <form action={publishTender}><input type="hidden" name="tender_id" value={id} /><SubmitButton>Publish to companies</SubmitButton></form>
        ) : (
          <form action={unpublishTender}><input type="hidden" name="tender_id" value={id} /><Button variant="secondary">Unpublish (back to review)</Button></form>
        )}
        {tender.status !== "cancelled" && (
          <form action={unpublishTender}><input type="hidden" name="tender_id" value={id} /><input type="hidden" name="to" value="cancelled" /><Button variant="danger">Mark cancelled</Button></form>
        )}
        <span className="text-xs text-muted">Only expert-approved requirements are shown to companies.</span>
      </Card>

      <SectionTitle>1 · Tender details</SectionTitle>
      <details className="rounded-2xl border border-line bg-white p-4" open={!tender.closing_at}>
        <summary className="font-semibold text-brand">Edit details</summary>
        <div className="mt-3"><TenderForm action={updateTender} tender={tender} buyers={buyers ?? []} submit="Save details" /></div>
      </details>

      <SectionTitle>2 · Documents</SectionTitle>
      <Card className="space-y-3">
        {(files ?? []).map((f) => (
          <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 last:border-0">
            <div className="text-sm">
              <a href={`/tender-files/${f.id}`} target="_blank" rel="noopener" className="font-semibold text-brand">v{f.version} · {f.file_name}</a>
              <div className="text-muted">{f.page_count} pages {f.is_addendum && "· addendum"} · {fmtDate(f.created_at, "en", true)}</div>
            </div>
            <form action={runExtraction}>
              <input type="hidden" name="tender_id" value={id} />
              <input type="hidden" name="file_id" value={f.id} />
              <SubmitButton variant="secondary" disabled={!aiConfigured()} pendingText="Reading with AI… (up to a few minutes)">Extract with AI</SubmitButton>
            </form>
          </div>
        ))}
        {!aiConfigured() && <Notice tone="warn">AI extraction is off: ANTHROPIC_API_KEY is not set on the server. You can still add requirements by hand below.</Notice>}
        <TenderFileUpload tenderId={id} />
      </Card>

      {latestRun && (
        <>
          <SectionTitle>3 · Latest AI run</SectionTitle>
          <Card className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-2">
              <Badge tone={latestRun.status === "succeeded" ? "good" : latestRun.status === "failed" ? "bad" : "warn"}>{latestRun.status}</Badge>
              <span className="text-muted">{latestRun.model} · {latestRun.prompt_version} · {latestRun.input_mode} · {fmtDate(latestRun.started_at, "en", true)}</span>
              {latestRun.tokens_in && <span className="text-muted">{latestRun.tokens_in} in / {latestRun.tokens_out} out tokens</span>}
            </div>
            {latestRun.error && <Notice tone="bad">{latestRun.error}</Notice>}
            {facts.length > 0 && (
              <>
                <table className="w-full text-left text-xs">
                  <thead><tr className="text-muted"><th className="py-1">Field</th><th>Value</th><th>Source</th></tr></thead>
                  <tbody>
                    {facts.map((f, i) => (
                      <tr key={i} className="border-t border-line align-top">
                        <td className="py-1 pr-2 font-medium">{f.field}</td>
                        <td className="pr-2">{f.value}</td>
                        <td>{f.verified ? <Badge tone="good">p.{f.page} ✓</Badge> : <Badge tone="warn">unverified</Badge>}<div className="text-muted">“{f.quote}”</div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <form action={applyFacts}>
                  <input type="hidden" name="tender_id" value={id} /><input type="hidden" name="run_id" value={latestRun.id} />
                  <SubmitButton variant="secondary">Apply verified facts to tender details</SubmitButton>
                </form>
              </>
            )}
            {notFoundList.length > 0 && <div><strong>Not found in document:</strong> {notFoundList.join("; ")}</div>}
          </Card>
        </>
      )}

      <SectionTitle>4 · Review requirements</SectionTitle>
      <div id="review" className="space-y-3">
        {easyDrafts > 0 && (
          <Card className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm">{easyDrafts} draft(s) have a verified quote and high confidence.</span>
            <form action={approveVerified}>
              <input type="hidden" name="tender_id" value={id} />
              <SubmitButton variant="secondary">Approve all {easyDrafts}</SubmitButton>
            </form>
          </Card>
        )}
        {sorted.map((r) => {
          const loc = locateQuote(pageText(r.source_file_id, r.source_page) ?? "", r.source_quote);
          return (
            <Card key={r.id} id={`req-${r.id}`} className="space-y-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge tone={REVIEW_TONE[r.review_status]}>{r.review_status}</Badge>
                <Badge>{r.kind}</Badge>
                {!r.mandatory && <Badge>optional</Badge>}
                <Badge tone={r.confidence === "high" ? "good" : r.confidence === "medium" ? "warn" : "bad"}>confidence {r.confidence}</Badge>
                {r.citation_verified ? <Badge tone="good">citation ✓ p.{r.source_page}</Badge> : <Badge tone="bad">citation not verified</Badge>}
                {r.is_sample && <Badge tone="sample">SAMPLE</Badge>}
              </div>
              <p className="font-medium">{r.text_en}</p>
              {r.text_sw && <p className="text-sm text-muted">{r.text_sw}</p>}
              {Object.keys(r.params ?? {}).length > 0 && (
                <code className="block overflow-x-auto rounded bg-paper p-2 text-xs">{JSON.stringify(r.params)}</code>
              )}
              <div className="rounded-xl bg-paper p-2 text-xs">
                <div className="mb-1 font-semibold">
                  Source: page {r.source_page ?? "?"}{r.source_clause ? ` · ${r.source_clause}` : ""}{" "}
                  {r.source_file_id && r.source_page && <a className="text-brand underline" target="_blank" rel="noopener" href={`/tender-files/${r.source_file_id}?page=${r.source_page}`}>open PDF page</a>}
                </div>
                {loc ? (
                  <p className="whitespace-pre-wrap">{loc[0]}<mark>{loc[1]}</mark>{loc[2]}</p>
                ) : (
                  <p className="italic text-muted">“{r.source_quote ?? "no quote"}” (not located in the page text)</p>
                )}
                {r.reviewer_note && <p className="mt-1 text-warn-dark">{r.reviewer_note}</p>}
              </div>
              <div className="flex flex-wrap gap-2">
                {r.review_status !== "approved" && r.review_status !== "added_by_expert" && r.review_status !== "edited" && (
                  <form action={reviewRequirement}>
                    <input type="hidden" name="id" value={r.id} /><input type="hidden" name="tender_id" value={id} /><input type="hidden" name="decision" value="approved" />
                    <Button>Approve</Button>
                  </form>
                )}
                {r.review_status !== "rejected" && (
                  <form action={reviewRequirement}>
                    <input type="hidden" name="id" value={r.id} /><input type="hidden" name="tender_id" value={id} /><input type="hidden" name="decision" value="rejected" />
                    <Button variant="danger">Reject</Button>
                  </form>
                )}
              </div>
              <details>
                <summary className="text-sm font-semibold text-brand">Edit / correct</summary>
                <div className="mt-2"><RequirementForm tenderId={id} req={r} files={files ?? []} /></div>
              </details>
            </Card>
          );
        })}
        {sorted.length === 0 && <Notice tone="info">No requirements yet. Run the AI extraction or add them by hand.</Notice>}
        <details id="add" className="rounded-2xl border border-line bg-white p-4" open={!!sp.addkind || (sorted.length === 0 && !aiConfigured())}>
          <summary className="font-semibold text-brand">+ Add a requirement by hand</summary>
          <div className="my-3 flex flex-wrap gap-1 text-xs">
            <span className="text-muted">Kind:</span>
            {REQ_KINDS.map((k) => (
              <a key={k} href={`?addkind=${k}#add`} className={`rounded-full border px-2 py-1 ${addKind === k ? "border-brand bg-brand text-white" : "border-line"}`}>{k}</a>
            ))}
          </div>
          <RequirementForm key={addKind} tenderId={id} req={null} files={files ?? []} defaultKind={addKind} />
        </details>
      </div>
    </div>
  );
}
