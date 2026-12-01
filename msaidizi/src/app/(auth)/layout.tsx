import Link from "next/link";
import { LangSwitch } from "@/components/LangSwitch";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-4 py-4">
      <header className="mb-6 flex items-center justify-between">
        <Link href="/" className="text-lg font-extrabold text-brand">Msaidizi</Link>
        <LangSwitch />
      </header>
      <main className="flex-1">{children}</main>
    </div>
  );
}
