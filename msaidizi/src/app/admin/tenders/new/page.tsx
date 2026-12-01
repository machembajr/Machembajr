import { requireStaff } from "@/lib/auth";
import { createTender } from "../../actions";
import { Card, Notice, PageHeader } from "@/components/ui";
import { TenderForm } from "../../TenderForm";

export default async function NewTender({ searchParams }: PageProps<"/admin/tenders/new">) {
  const sp = await searchParams;
  const { supabase } = await requireStaff();
  const { data: buyers } = await supabase.from("buyers").select("id,name").order("name");
  return (
    <div>
      <PageHeader title="New tender" subtitle="Create the tender, then upload its PDF and run the AI extraction." back={{ href: "/admin", label: "Queue" }} />
      {sp.error && <Notice tone="bad">Could not save. Check the fields.</Notice>}
      <Card><TenderForm action={createTender} tender={null} buyers={buyers ?? []} submit="Create draft" /></Card>
    </div>
  );
}
