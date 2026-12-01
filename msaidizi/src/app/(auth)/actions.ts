"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext, siteOrigin } from "@/lib/origin";

async function syncLocaleCookie(lang: string | null | undefined) {
  if (lang === "sw" || lang === "en") {
    (await cookies()).set("locale", lang, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax" });
  }
}

export async function signIn(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(formData.get("next"));
  if (!email || !password) redirect(`/login?error=missing&next=${encodeURIComponent(next)}`);

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error || !data.user) redirect(`/login?error=invalid&next=${encodeURIComponent(next)}`);

  const { data: profile } = await supabase.from("profiles").select("preferred_language").eq("user_id", data.user.id).maybeSingle();
  await syncLocaleCookie(profile?.preferred_language);

  if (next === "/app") {
    const [{ data: staff }, { data: member }] = await Promise.all([
      supabase.from("staff_roles").select("role").eq("user_id", data.user.id).maybeSingle(),
      supabase.from("company_members").select("company_id").eq("user_id", data.user.id).limit(1).maybeSingle(),
    ]);
    if (!member) redirect(staff ? "/admin" : "/app/start");
  }
  redirect(next);
}

export async function sendMagicLink(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) redirect("/login?error=missing");
  const supabase = await createClient();
  await supabase.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/app` },
  });
  // Same message whether or not the account exists (no account enumeration).
  redirect("/login?sent=1");
}

export async function signUp(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const fullName = String(formData.get("full_name") ?? "").trim();
  const lang = formData.get("preferred_language") === "en" ? "en" : "sw";
  if (formData.get("accept") !== "on") redirect("/signup?error=terms");
  if (!email || password.length < 8) redirect("/signup?error=weak");

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { full_name: fullName, preferred_language: lang },
      emailRedirectTo: `${await siteOrigin()}/auth/callback?next=/app/start`,
    },
  });
  if (error) redirect(`/signup?error=failed`);
  await syncLocaleCookie(lang);
  if (data.session) redirect("/app/start");
  redirect("/signup?check=1");
}
