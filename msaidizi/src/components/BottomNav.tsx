"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cx } from "./ui";

const items = [
  { href: "/app", key: "home", icon: "M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" },
  { href: "/app/tenders", key: "tenders", icon: "M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h6" },
  { href: "/app/documents", key: "documents", icon: "M4 7h6l2 2h8v10H4zM4 7V5h6" },
  { href: "/app/profile", key: "profile", icon: "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zm-7 9a7 7 0 0 1 14 0" },
] as const;

export function BottomNav({ labels }: { labels: Record<(typeof items)[number]["key"], string> }) {
  const path = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="mx-auto grid max-w-2xl grid-cols-4">
        {items.map((it) => {
          const active = it.href === "/app" ? path === "/app" : path.startsWith(it.href);
          return (
            <li key={it.key}>
              <Link
                href={it.href}
                aria-current={active ? "page" : undefined}
                className={cx("flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium", active ? "text-brand" : "text-muted")}
              >
                <svg viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={it.icon} />
                </svg>
                {labels[it.key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** The same navigation as a horizontal bar, for tablets and laptops. */
export function TopNav({ labels }: { labels: Record<(typeof items)[number]["key"], string> }) {
  const path = usePathname();
  return (
    <nav className="hidden md:block" aria-label="Main">
      <ul className="flex gap-1">
        {items.map((it) => {
          const active = it.href === "/app" ? path === "/app" : path.startsWith(it.href);
          return (
            <li key={it.key}>
              <Link href={it.href} aria-current={active ? "page" : undefined}
                className={cx("inline-flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-semibold", active ? "bg-brand/10 text-brand" : "text-muted hover:bg-paper")}>
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={it.icon} />
                </svg>
                {labels[it.key]}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
