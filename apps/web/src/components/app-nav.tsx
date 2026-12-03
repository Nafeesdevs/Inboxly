"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, BarChart3, FileText, Inbox, LayoutTemplate, PenSquare, Settings, Users } from "./icons";
import { cn } from "./ui";

export const NAV = [
  { href: "/app", label: "Compose", icon: PenSquare, exact: true },
  { href: "/app/inbox", label: "Inbox", icon: Inbox },
  { href: "/app/drafts", label: "Drafts & sent", icon: FileText },
  { href: "/app/templates", label: "Templates", icon: LayoutTemplate },
  { href: "/app/contacts", label: "Contacts", icon: Users },
  { href: "/app/insights", label: "Insights", icon: BarChart3 },
  { href: "/app/status", label: "Status", icon: Activity },
  { href: "/app/settings", label: "Settings", icon: Settings },
];

export function AppNav({ counts }: { counts: { review: number; questions: number } }) {
  const path = usePathname();
  return (
    <nav className="space-y-0.5" aria-label="App">
      {NAV.map((item) => {
        const active = item.exact ? path === item.href : path.startsWith(item.href);
        const badge = item.href === "/app/drafts" ? counts.review + counts.questions : 0;
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group flex items-center gap-3 rounded-[10px] px-3 py-2 text-[14px] font-medium transition-[background-color,color,box-shadow] duration-150",
              // Selected = a key held down: recessed, darker ink
              active
                ? "bg-ink-100 text-ink-950 shadow-[inset_0_1px_2px_rgb(26_34_56/0.12),inset_0_0_0_1px_rgb(26_34_56/0.06)]"
                : "text-ink-600 hover:bg-ink-900/[0.04] hover:text-ink-900",
            )}
          >
            <item.icon className={cn("size-[18px]", active ? "text-ink-900" : "text-ink-400 group-hover:text-ink-700")} />
            {item.label}
            {badge > 0 && <span className="ml-auto min-w-5 rounded-[6px] bg-ink-900 px-1.5 py-0.5 text-center text-[11px] font-semibold text-white tabular-nums">{badge}</span>}
          </Link>
        );
      })}
    </nav>
  );
}

export function MobileNav() {
  const path = usePathname();
  return (
    <nav className="flex gap-1.5 overflow-x-auto px-4 pb-3 lg:hidden" aria-label="App">
      {NAV.map((item) => {
        const active = item.exact ? path === item.href : path.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn("flex shrink-0 items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium", active ? "key-ink" : "key-paper text-ink-700")}
          >
            <item.icon className="size-3.5" /> {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
