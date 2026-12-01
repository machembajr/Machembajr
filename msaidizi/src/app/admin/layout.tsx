import Link from "next/link";
import { requireStaff, getMyCompany } from "@/lib/auth";

export const metadata = { title: "Msaidizi admin" };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireStaff();
  const company = await getMyCompany();
  const nav = [
    ["/admin", "Queue"], ["/admin/companies", "Companies"], ["/admin/tenders/new", "New tender"], ["/admin/reference", "Reference data"], ["/admin/accuracy", "Accuracy"], ["/admin/team", "Team"],
  ];
  return (
    <div className="mx-auto min-h-dvh max-w-6xl">
      <header className="sticky top-0 z-10 border-b border-line bg-white px-4 py-2">
        <div className="flex items-center justify-between">
          <Link href="/admin" className="font-extrabold text-brand">Msaidizi · Expert review</Link>
          <div className="flex items-center gap-3 text-xs text-muted">
            <span className="rounded-full bg-paper px-2 py-0.5 font-semibold">{role}</span>
            {company && <Link href="/app" className="font-semibold text-brand underline">Company app</Link>}
            <form action="/auth/signout" method="post"><button className="font-semibold">Sign out</button></form>
          </div>
        </div>
        <nav className="-mx-1 mt-1 flex gap-1 overflow-x-auto text-sm">
          {nav.map(([href, label]) => (
            <Link key={href} href={href} className="whitespace-nowrap rounded-lg px-2 py-1.5 font-medium text-ink hover:bg-paper">{label}</Link>
          ))}
        </nav>
      </header>
      <main className="px-4 py-4">{children}</main>
    </div>
  );
}
