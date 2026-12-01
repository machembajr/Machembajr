"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { registerTenderFile } from "@/app/admin/actions";
import { Button, Field, Input, Notice } from "./ui";

export function TenderFileUpload({ tenderId }: { tenderId: string }) {
  const [msg, setMsg] = useState<{ tone: "bad" | "good" | "warn"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const file = fd.get("file") as File | null;
    setMsg(null);
    if (!file || file.size === 0) return setMsg({ tone: "bad", text: "Choose a PDF." });
    if (file.type !== "application/pdf") return setMsg({ tone: "bad", text: "Only PDF files." });
    if (file.size > 30 * 1024 * 1024) return setMsg({ tone: "bad", text: "PDF is larger than 30 MB." });
    start(async () => {
      const path = `${tenderId}/${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]+/g, "_").slice(-80)}`;
      const { error } = await createClient().storage.from("tender-docs").upload(path, file, { contentType: "application/pdf" });
      if (error) return setMsg({ tone: "bad", text: `Upload failed: ${error.message}` });
      const reg = new FormData();
      reg.set("tender_id", tenderId);
      reg.set("storage_path", path);
      reg.set("file_name", file.name);
      reg.set("is_addendum", fd.get("is_addendum") === "on" ? "true" : "false");
      const res = await registerTenderFile(reg);
      if (!res.ok) return setMsg({ tone: "bad", text: res.error ?? "Failed" });
      form.reset();
      setMsg(res.scanned
        ? { tone: "warn", text: `Uploaded (${res.pages} pages). Little or no text layer: looks scanned. AI will read the images; citations cannot be machine-verified, so check each one.` }
        : { tone: "good", text: `Uploaded and read ${res.pages} pages.` });
      router.refresh();
    });
  }

  return (
    <form onSubmit={onSubmit} className="space-y-3">
      {msg && <Notice tone={msg.tone}>{msg.text}</Notice>}
      <Field label="Tender PDF"><Input name="file" type="file" accept="application/pdf" className="py-2" required /></Field>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="is_addendum" className="size-5 accent-brand" /> This is an addendum</label>
      <Button type="submit" disabled={pending} className="w-full">{pending ? "Uploading and reading…" : "Upload PDF"}</Button>
    </form>
  );
}
