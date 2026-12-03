"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Bell, CheckCircle2, Clock, Info, PlugZap } from "@/components/icons";
import { api } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { cn } from "./ui";

interface Item {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string | null;
  read: boolean;
  createdAt: string;
}

const ICONS: Record<string, typeof Bell> = {
  send_failed: AlertTriangle,
  reconnect_needed: PlugZap,
  follow_up: Clock,
  sent: CheckCircle2,
  info: Info,
};

/** "No silent failures": failed sends, lost mailbox access and follow-ups all land here. */
export function NotificationsBell() {
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<{ unread: number; items: Item[] }>({ unread: 0, items: [] });
  const ref = useRef<HTMLDivElement>(null);

  const load = useCallback(() => {
    api<{ unread: number; items: Item[] }>("/api/notifications").then(setData).catch(() => undefined);
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 30_000);
    return () => clearInterval(t);
  }, [load]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && data.unread > 0) {
      await api("/api/notifications", { body: {} }).catch(() => undefined);
      setData((d) => ({ unread: 0, items: d.items }));
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} className="relative grid size-10 place-items-center rounded-xl text-ink-700 hover:bg-white" aria-label="Notifications">
        <Bell className="size-5" />
        {data.unread > 0 && (
          <span className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-semibold text-white">
            {data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-[360px] overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-pop">
          <div className="border-b border-ink-100 px-4 py-3 text-sm font-semibold">Notifications</div>
          <div className="max-h-[420px] overflow-y-auto">
            {data.items.length === 0 && <p className="px-4 py-10 text-center text-sm text-ink-500">You're all caught up.</p>}
            {data.items.map((n) => {
              const Icon = ICONS[n.kind] ?? Info;
              const content = (
                <div className={cn("flex gap-3 px-4 py-3 hover:bg-ink-50", !n.read && "bg-ink-50")}>
                  <Icon className={cn("mt-0.5 size-4 shrink-0", n.kind === "send_failed" || n.kind === "reconnect_needed" ? "text-rose-500" : "text-brand-500")} />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-ink-900">{n.title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-500">{n.body}</p>
                    <p className="mt-1 text-[11px] text-ink-400">{timeAgo(n.createdAt)}</p>
                  </div>
                </div>
              );
              return n.link ? (
                <Link key={n.id} href={n.link} onClick={() => setOpen(false)} className="block border-b border-ink-100 last:border-0">
                  {content}
                </Link>
              ) : (
                <div key={n.id} className="border-b border-ink-100 last:border-0">
                  {content}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
