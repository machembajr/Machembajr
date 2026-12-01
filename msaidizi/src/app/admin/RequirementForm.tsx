import { Field, Input, Select, Textarea } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";
import { MoneyInput } from "@/components/MoneyInput";
import { PARAM_FIELDS, REQ_KINDS, type ReqKind } from "@/lib/admin-params";
import { roman } from "@/lib/format";
import { saveRequirement } from "./actions";

type Req = {
  id?: string; kind: string; text_en: string; text_sw: string | null; mandatory: boolean; params: Record<string, unknown>;
  source_file_id: string | null; source_page: number | null; source_clause: string | null; source_quote: string | null;
};

export function RequirementForm({ tenderId, req, files, defaultKind }: { tenderId: string; req: Req | null; files: { id: string; file_name: string | null; version: number }[]; defaultKind?: ReqKind }) {
  const kind = (req?.kind ?? defaultKind ?? "other") as ReqKind;
  const p = req?.params ?? {};
  const pv = (k: string) => (p[k] === undefined || p[k] === null ? "" : String(p[k]));
  return (
    <form action={saveRequirement} className="grid gap-3 sm:grid-cols-2">
      <input type="hidden" name="tender_id" value={tenderId} />
      {req?.id && <input type="hidden" name="id" value={req.id} />}
      <Field label="Kind" hint={req ? "Changing the kind clears its parameters; save, then edit again to fill the new ones." : undefined}>
        <Select name="kind" defaultValue={kind}>{REQ_KINDS.map((k) => <option key={k} value={k}>{k}</option>)}</Select>
      </Field>
      <label className="flex items-center gap-2 self-end pb-2 text-sm">
        <input type="checkbox" name="mandatory" defaultChecked={req?.mandatory ?? true} className="size-5 accent-brand" /> Mandatory
      </label>
      <div className="sm:col-span-2"><Field label="Requirement (English) *"><Textarea name="text_en" rows={2} required defaultValue={req?.text_en ?? ""} /></Field></div>
      <div className="sm:col-span-2"><Field label="Requirement (Swahili)"><Textarea name="text_sw" rows={2} defaultValue={req?.text_sw ?? ""} /></Field></div>
      {PARAM_FIELDS[kind].map((f) => (
        <Field key={f.name} label={`param: ${f.name}`}>
          {f.type === "select" ? (
            <Select name={`p_${f.name}`} defaultValue={pv(f.name)}><option value="">–</option>{f.options.map((o) => <option key={o}>{o}</option>)}</Select>
          ) : f.type === "class" ? (
            <Select name={`p_${f.name}`} defaultValue={pv(f.name)}><option value="">–</option>{[1, 2, 3, 4, 5, 6, 7].map((c) => <option key={c} value={c}>Class {roman(c)} ({c})</option>)}</Select>
          ) : f.type === "bool" ? (
            <Select name={`p_${f.name}`} defaultValue={pv(f.name)}><option value="">–</option><option value="true">yes</option><option value="false">no</option></Select>
          ) : f.type === "money" ? (
            <MoneyInput name={`p_${f.name}`} defaultValue={pv(f.name) || null} />
          ) : (
            <Input name={`p_${f.name}`} defaultValue={pv(f.name)} inputMode={f.type === "text" ? undefined : "numeric"} />
          )}
        </Field>
      ))}
      <Field label="Source file">
        <Select name="source_file_id" defaultValue={req?.source_file_id ?? files.at(-1)?.id ?? ""}>
          <option value="">–</option>
          {files.map((f) => <option key={f.id} value={f.id}>v{f.version} {f.file_name}</option>)}
        </Select>
      </Field>
      <Field label="Page"><Input name="source_page" type="number" min={1} defaultValue={req?.source_page ?? ""} /></Field>
      <Field label="Clause"><Input name="source_clause" defaultValue={req?.source_clause ?? ""} placeholder="BDS ITB 19.1" /></Field>
      <div className="sm:col-span-2"><Field label="Exact quote from the page" hint="Copy the words exactly. It is checked against the PDF text."><Textarea name="source_quote" rows={3} defaultValue={req?.source_quote ?? ""} /></Field></div>
      <div className="sm:col-span-2"><SubmitButton className="w-full">{req?.id ? "Save changes" : "Add requirement"}</SubmitButton></div>
    </form>
  );
}
