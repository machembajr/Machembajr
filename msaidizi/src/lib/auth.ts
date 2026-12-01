import "server-only";
import { cache } from "react";
import { redirect, notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const getSession = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return { supabase, user: data.user };
});

export async function requireUser() {
  const s = await getSession();
  if (!s.user) redirect("/login");
  return { supabase: s.supabase, user: s.user };
}

export type Company = {
  id: string; name: string; brela_reg_no: string | null; tin: string | null; vat_no: string | null;
  region: string | null; district: string | null; address: string | null; special_group: string;
  is_sample: boolean;
};

export const getMyCompany = cache(async (): Promise<Company | null> => {
  const { supabase, user } = await getSession();
  if (!user) return null;
  const { data } = await supabase
    .from("company_members")
    .select("companies(id,name,brela_reg_no,tin,vat_no,region,district,address,special_group,is_sample)")
    .eq("user_id", user.id)
    .limit(1)
    .maybeSingle();
  return (data?.companies as unknown as Company) ?? null;
});

export async function requireCompany() {
  const { supabase, user } = await requireUser();
  const company = await getMyCompany();
  if (!company) redirect("/app/start");
  return { supabase, user, company };
}

export const getStaffRole = cache(async (): Promise<"admin" | "reviewer" | null> => {
  const { supabase, user } = await getSession();
  if (!user) return null;
  const { data } = await supabase.from("staff_roles").select("role").eq("user_id", user.id).maybeSingle();
  return (data?.role as "admin" | "reviewer") ?? null;
});

export async function requireStaff() {
  const { supabase, user } = await requireUser();
  const role = await getStaffRole();
  if (!role) notFound();
  return { supabase, user, role };
}
