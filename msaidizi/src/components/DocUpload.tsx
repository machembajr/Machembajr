"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registerDocument } from "@/app/app/actions";
import { Button, Field, Input, Notice, Select } from "./ui";

const MAX = 10 * 1024 * 1024;
const OK_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

type Labels = Record<
  "add" | "type" | "title" | "file" | "fileHint" | "issue" | "expiry" | "save" | "saving" | "errTooBig" | "errType" |
  "errUpload" | "errInvalid" | "errDates" | "done" | "choose", string>;

export function DocUpload({ companyId, types, labels }: {
  companyId: string;
  types: { code: string; name: string; hasExpiry: boolean }[];
  labels: Labels;
}) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState<{ tone: "bad" | "good"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const hasExpiry = types.find((x) => x.code === code)?.hasExpiry ?? false;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("file") as File | null;
    setMsg(null);
    start(async () => {
      let path: string | null = null;
      if (file && file.size > 0) {
        if (file.size > MAX) return setMsg({ tone: "bad", text: labels.errTooBig });
        if (!OK_TYPES.includes(file.type)) return setMsg({ tone: "bad", text: labels.errType });
        const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
        path = `${companyId}/${crypto.randomUUID()}-${safe}`;
        const { error } = await createClient().storage.from("company-docs").upload(path, file, { contentType: file.type });
        if (error) return setMsg({ tone: "bad", text: labels.errUpload });
      }
      fd.delete("file");
      if (path) fd.set("storage_path", path);
      const res = await registerDocument(fd);
      if (!res.ok) {
        if (path) await createClient().storage.from("company-docs").remove([path]);
        return setMsg({ tone: "bad", text: res.error === "dates" ? labels.errDates : labels.errInvalid });
      }
      form.reset();
      setCode("");
      setMsg({ tone: "good", text: labels.done });
      router.refresh();
    });
  }

  return (
    <details className="rounded-2xl border border-line bg-white p-4">
      <summary className="font-semibold text-brand">+ {labels.add}</summary>
      <form onSubmit={onSubmit} className="mt-3 space-y-3">
        {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
        <Field label={labels.type}>
          <Select name="document_type_code" required value={code} onChange={(e) => setCode(e.target.value)}>
            <option value="" disabled>{labels.choose}</option>
            {types.map((x) => <option key={x.code} value={x.code}>{x.name}</option>)}
          </Select>
        </Field>
        <Field label={labels.title}>
          <Input name="title" required maxLength={200} defaultValue={types.find((x) => x.code === code)?.name ?? ""} key={code} />
        </Field>
        <Field label={labels.file} hint={labels.fileHint}>
          <Input name="file" type="file" accept="application/pdf,image/jpeg,image/png,image/webp" className="py-2" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={labels.issue}><Input name="issue_date" type="date" /></Field>
          <Field label={labels.expiry}><Input name="expiry_date" type="date" required={hasExpiry} /></Field>
        </div>
        <Button type="submit" className="w-full" disabled={pending}>{pending ? labels.saving : labels.save}</Button>
      </form>
    </details>
  );
}
