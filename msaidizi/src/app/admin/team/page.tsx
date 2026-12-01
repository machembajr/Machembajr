import { requireStaff } from "@/lib/auth";
import { fmtDate } from "@/lib/format";
import { setStaffRole } from "../actions";
import { Badge, Card, Field, Input, Notice, PageHeader, Select } from "@/components/ui";
import { SubmitButton } from "@/components/SubmitButton";

const MESSAGES: Record<string, [string, "good" | "bad"]> = {
  ok: ["Role saved.", "good"],
  removed: ["Role removed. That person is now a normal company user.", "good"],
  not_found: ["No account with that email. Ask the person to sign up first, then try again.", "bad"],
  self: ["You cannot remove your own admin role.", "bad"],
  role: ["Only admins can manage the team.", "bad"],
  email: ["Enter an email address.", "bad"],
  failed: ["Could not save. Try again.", "bad"],
};

export default async function Team({ searchParams }: PageProps<"/admin/team">) {
  const sp = await searchParams;
  const { supabase, role } = await requireStaff();
  const { data: staff } = await supabase.rpc("list_staff");
  const msg = typeof sp.msg === "string" ? MESSAGES[sp.msg] : null;

  return (
    <div>
      <PageHeader title="Team" subtitle="Admins manage everything. Reviewers check AI results and publish tenders. Company users see only their own company." />
      {msg && <div className="mb-3"><Notice tone={msg[1]}>{msg[0]}</Notice></div>}
      <Card className="mb-4 p-0">
        <ul className="divide-y divide-line text-sm">
          {((staff ?? []) as { user_id: string; email: string; role: string; created_at: string }[]).map((s) => (
            <li key={s.user_id} className="flex flex-wrap items-center justify-between gap-2 p-3">
              <span className="break-all">{s.email}</span>
              <span className="flex items-center gap-2">
                <Badge tone={s.role === "admin" ? "info" : "neutral"}>{s.role}</Badge>
                <span className="text-xs text-muted">since {fmtDate(s.created_at, "en")}</span>
              </span>
            </li>
          ))}
        </ul>
      </Card>
      {role === "admin" ? (
        <Card>
          <form action={setStaffRole} className="grid gap-3 sm:grid-cols-[1fr_auto_auto] sm:items-end">
            <Field label="Email of a registered user"><Input name="email" type="email" required /></Field>
            <Field label="Role">
              <Select name="role" defaultValue="reviewer">
                <option value="reviewer">Reviewer (procurement expert)</option>
                <option value="admin">Admin</option>
                <option value="none">Remove role</option>
              </Select>
            </Field>
            <SubmitButton>Save</SubmitButton>
          </form>
        </Card>
      ) : <Notice tone="info">Only admins can change roles.</Notice>}
    </div>
  );
}
