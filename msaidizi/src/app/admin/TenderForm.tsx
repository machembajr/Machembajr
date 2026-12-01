import { Field, Input, Select } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { MoneyInput } from "@/components/MoneyInput";
import { CRB_CATEGORIES, REGIONS } from "@/lib/profile";
import { roman } from "@/lib/format";
import { isoToEatInput } from "@/lib/admin-params";

type Tender = Record<string, unknown> | null;
const v = (t: Tender, k: string) => (t?.[k] === null || t?.[k] === undefined ? "" : String(t[k]));

export function TenderForm({ action, tender, buyers, submit }: {
  action: (fd: FormData) => Promise<void>;
  tender: Tender;
  buyers: { id: string; name: string }[];
  submit: string;
}) {
  const tri = (name: string) => (
    <Select name={name} defaultValue={v(tender, name) || "not_stated"}>
      <option value="not_stated">Not stated</option><option value="yes">Yes</option><option value="no">No</option>
    </Select>
  );
  return (
    <form action={action} className="grid gap-3 sm:grid-cols-2">
      {tender && <input type="hidden" name="id" value={String(tender.id)} />}
      <div className="sm:col-span-2"><Field label="Title *"><Input name="title" required defaultValue={v(tender, "title")} /></Field></div>
      <Field label="Reference no."><Input name="ref_no" defaultValue={v(tender, "ref_no")} /></Field>
      <Field label="Buyer (procuring entity)">
        <Select name="buyer_id" defaultValue={v(tender, "buyer_id")}>
          <option value="">–</option>
          {buyers.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
        </Select>
      </Field>
      <Field label="Sector"><Input name="sector" defaultValue={v(tender, "sector")} placeholder="Education, Roads, Water…" /></Field>
      <Field label="Region">
        <Select name="region" defaultValue={v(tender, "region")}><option value="">–</option>{REGIONS.map((r) => <option key={r}>{r}</option>)}</Select>
      </Field>
      <Field label="Procurement method"><Input name="procurement_method" defaultValue={v(tender, "procurement_method")} /></Field>
      <Field label="Source">
        <Select name="source" defaultValue={v(tender, "source") || "other"}>
          <option value="nest">NeST</option><option value="newspaper">Newspaper</option><option value="buyer_site">Buyer website</option><option value="other">Other</option>
        </Select>
      </Field>
      <div className="sm:col-span-2"><Field label="Source URL"><Input name="source_url" type="url" defaultValue={v(tender, "source_url")} /></Field></div>
      <Field label="CRB category required">
        <Select name="crb_category_required" defaultValue={v(tender, "crb_category_required")}><option value="">Not stated</option>{CRB_CATEGORIES.map((c) => <option key={c}>{c}</option>)}</Select>
      </Field>
      <Field label="Lowest CRB class accepted" hint="'Class V and above' → V">
        <Select name="crb_class_required" defaultValue={v(tender, "crb_class_required")}><option value="">Not stated</option>{[1, 2, 3, 4, 5, 6, 7].map((c) => <option key={c} value={c}>Class {roman(c)}</option>)}</Select>
      </Field>
      <Field label="Estimated value (TZS)" hint="Leave empty if the tender does not state it"><MoneyInput name="estimated_value_tzs" defaultValue={v(tender, "estimated_value_tzs") || null} /></Field>
      <Field label="Closing (EAT)"><Input name="closing_at" type="datetime-local" defaultValue={isoToEatInput(v(tender, "closing_at"))} /></Field>
      <Field label="Clarification deadline (EAT)"><Input name="clarification_deadline" type="datetime-local" defaultValue={isoToEatInput(v(tender, "clarification_deadline"))} /></Field>
      <Field label="Site visit / pre-bid (EAT)"><Input name="site_visit_at" type="datetime-local" defaultValue={isoToEatInput(v(tender, "site_visit_at"))} /></Field>
      <Field label="Site visit mandatory">{tri("site_visit_mandatory")}</Field>
      <Field label="Joint venture allowed">{tri("jv_allowed")}</Field>
      <Field label="Reserved for special groups">{tri("reserved_for_special_groups")}</Field>
      <Field label="Bid security">
        <Select name="bid_security_type" defaultValue={v(tender, "bid_security_type") || "not_stated"}>
          <option value="not_stated">Not stated</option><option value="guarantee">Bank guarantee</option><option value="declaration">Bid-securing declaration</option><option value="none">None</option>
        </Select>
      </Field>
      <Field label="Bid security amount (TZS)"><MoneyInput name="bid_security_amount_tzs" defaultValue={v(tender, "bid_security_amount_tzs") || null} /></Field>
      <Field label="Bid validity (days)"><Input name="bid_validity_days" type="number" defaultValue={v(tender, "bid_validity_days")} /></Field>
      <Field label="Published on source"><Input name="published_on_source_at" type="date" defaultValue={v(tender, "published_on_source_at")} /></Field>
      <div className="sm:col-span-2"><SubmitButton className="w-full">{submit}</SubmitButton></div>
    </form>
  );
}
