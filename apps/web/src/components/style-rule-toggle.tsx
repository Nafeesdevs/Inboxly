"use client";

import { useState } from "react";
import { api } from "@/lib/client";
import { cn } from "./ui";

export function StyleRuleToggle({ id, active: initial }: { id: string; active: boolean }) {
  const [active, setActive] = useState(initial);
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    setBusy(true);
    try {
      await api(`/api/style-rules/${id}`, { method: "PATCH", body: { active: !active } });
      setActive(!active);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      role="switch"
      aria-checked={active}
      onClick={flip}
      disabled={busy}
      className={cn("relative h-6 w-11 rounded-full transition", active ? "bg-brand-600" : "bg-ink-300")}
    >
      <span className={cn("absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition", active && "translate-x-5")} />
    </button>
  );
}
