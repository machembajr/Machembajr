import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Opens a private document through a short-lived signed URL. RLS limits it to the owner company.
export async function GET(request: NextRequest, ctx: RouteContext<"/app/documents/[id]/open">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: doc } = await supabase.from("company_documents").select("storage_path").eq("id", id).maybeSingle();
  if (!doc?.storage_path) return new NextResponse("Not found", { status: 404 });
  const { data } = await supabase.storage.from("company-docs").createSignedUrl(doc.storage_path, 60);
  if (!data?.signedUrl) return new NextResponse("Not found", { status: 404 });
  return NextResponse.redirect(data.signedUrl);
}
