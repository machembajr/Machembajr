import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Admin opens a company document: logged, then a 60-second signed URL. RLS allows only admins.
export async function GET(_req: NextRequest, ctx: RouteContext<"/admin/companies/[id]/documents/[docId]/open">) {
  const { id, docId } = await ctx.params;
  const supabase = await createClient();
  const { data: doc } = await supabase.from("company_documents").select("storage_path").eq("id", docId).eq("company_id", id).maybeSingle();
  if (!doc?.storage_path) return new NextResponse("Not found", { status: 404 });
  const { error } = await supabase.rpc("log_admin_access", { p_company: id, p_action: "open_document", p_target: docId });
  if (error) return new NextResponse("Not allowed", { status: 403 });
  const { data } = await supabase.storage.from("company-docs").createSignedUrl(doc.storage_path, 60);
  if (!data?.signedUrl) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
