import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Signed link to a tender PDF. RLS: staff always; companies only for published/closed tenders.
export async function GET(request: NextRequest, ctx: RouteContext<"/tender-files/[id]">) {
  const { id } = await ctx.params;
  const supabase = await createClient();
  const { data: f } = await supabase.from("tender_files").select("storage_path").eq("id", id).maybeSingle();
  if (!f) return new NextResponse("Not found", { status: 404 });
  const { data } = await supabase.storage.from("tender-docs").createSignedUrl(f.storage_path, 120);
  if (!data?.signedUrl) return new NextResponse("Not found", { status: 404 });
  const page = request.nextUrl.searchParams.get("page");
  return NextResponse.redirect(data.signedUrl + (page ? `#page=${Number(page)}` : ""));
}
