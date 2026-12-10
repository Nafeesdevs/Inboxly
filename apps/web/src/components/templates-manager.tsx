"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock, Clock, LayoutTemplate, Pencil, Play, Plus, Sparkles, Trash2 } from "@/components/icons";
import type { DraftView } from "@/lib/views";
import { api, ApiError } from "@/lib/client";
import { formatDateTime } from "@/lib/format";
import { Badge, Button, Card, CardHeader, EmptyState, Field, Input, SkeletonRows, Switch, Textarea } from "./ui";

type Kind = "none" | "daily" | "weekdays" | "weekly";
interface Template {
  id: string;
  name: string;
  command: string;
  scheduleKind: Kind;
  scheduleTime: string | null;
  scheduleWeekday: number | null;
  enabled: boolean;
  schedule: string;
  nextRunAt: string | null;
  lastRunAt: string | null;
  runCount: number;
}
interface Preset {
  name: string;
  command: string;
  scheduleKind: Kind;
  scheduleTime: string | null;
  description: string;
}
type FormState = { id?: string; name: string; command: string; scheduleKind: Kind; scheduleTime: string; scheduleWeekday: number; enabled: boolean };

const EMPTY: FormState = { name: "", command: "", scheduleKind: "none", scheduleTime: "18:00", scheduleWeekday: 5, enabled: true };
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function TemplatesManager() {
  const router = useRouter();
  const [data, setData] = useState<{ templates: Template[]; presets: Preset[] } | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    api<{ templates: Template[]; presets: Preset[] }>("/api/templates").then(setData);
  }, []);
  useEffect(load, [load]);

  const save = async () => {
    if (!form) return;
    setBusy("save");
    setError(null);
    try {
      const body = {
        name: form.name,
        command: form.command,
        scheduleKind: form.scheduleKind,
        scheduleTime: form.scheduleKind === "none" ? null : form.scheduleTime,
        scheduleWeekday: form.scheduleKind === "weekly" ? form.scheduleWeekday : null,
        enabled: form.enabled,
      };
      if (form.id) await api(`/api/templates/${form.id}`, { method: "PATCH", body });
      else await api("/api/templates", { body });
      setForm(null);
      load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't save");
    } finally {
      setBusy(null);
    }
  };

  const toggle = async (t: Template) => {
    setBusy(`toggle:${t.id}`);
    await api(`/api/templates/${t.id}`, {
      method: "PATCH",
      body: { name: t.name, command: t.command, scheduleKind: t.scheduleKind, scheduleTime: t.scheduleTime, scheduleWeekday: t.scheduleWeekday, enabled: !t.enabled },
    }).catch(() => undefined);
    setBusy(null);
    load();
  };

  const run = async (t: Template) => {
    setBusy(`run:${t.id}`);
    setError(null);
    try {
      const d = await api<DraftView>(`/api/templates/${t.id}/run`, { body: {} });
      router.push(`/app/drafts/${d.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't run the template");
      setBusy(null);
    }
  };

  const remove = async (t: Template) => {
    if (!confirm(`Delete "${t.name}"?`)) return;
    await api(`/api/templates/${t.id}`, { method: "DELETE" });
    load();
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
      <div className="space-y-6">
        {error && <p className="rounded-[10px] bg-rose-50 p-3 text-sm text-rose-800 shadow-[inset_0_0_0_1px_var(--color-rose-200)]">{error}</p>}
        <Card>
          <CardHeader
            title="Your templates"
            subtitle="Run any template now, or let it prepare a draft on a schedule."
            icon={<LayoutTemplate className="size-4" />}
            action={
              <Button size="sm" onClick={() => setForm({ ...EMPTY })}>
                <Plus className="size-3.5" /> New
              </Button>
            }
          />
          {!data ? (
            <SkeletonRows rows={3} />
          ) : data.templates.length === 0 ? (
            <EmptyState icon={<LayoutTemplate className="size-5" />} title="No templates yet" body="Start from a preset on the right, or create your own." />
          ) : (
            <ul className="divide-y divide-ink-100">
              {data.templates.map((t) => (
                <li key={t.id} className="flex flex-wrap items-start gap-x-4 gap-y-3 px-5 py-4">
                  <div className="w-full min-w-0 sm:w-auto sm:flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold text-ink-900">{t.name}</p>
                      <Badge tone={t.scheduleKind === "none" ? "gray" : t.enabled ? "violet" : "gray"}>
                        {t.scheduleKind === "none" ? <Play className="size-3" /> : <CalendarClock className="size-3" />} {t.schedule}
                      </Badge>
                      {t.scheduleKind !== "none" && !t.enabled && <Badge tone="amber">Paused</Badge>}
                    </div>
                    <p className="mt-1 font-mono text-xs break-words text-ink-500">{t.command}</p>
                    <p className="mt-1.5 text-xs text-ink-400">
                      {t.nextRunAt && t.enabled ? `Next draft ${formatDateTime(t.nextRunAt)}. ` : ""}Used {t.runCount} {t.runCount === 1 ? "time" : "times"}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    {t.scheduleKind !== "none" && (
                      <Switch className="mr-2" checked={t.enabled} label="Enable schedule" disabled={busy === `toggle:${t.id}`} onChange={() => void toggle(t)} />
                    )}
                    <Button size="sm" onClick={() => void run(t)} loading={busy === `run:${t.id}`}>
                      <Sparkles className="size-3.5" /> Draft now
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label="Edit"
                      onClick={() =>
                        setForm({ id: t.id, name: t.name, command: t.command, scheduleKind: t.scheduleKind, scheduleTime: t.scheduleTime ?? "18:00", scheduleWeekday: t.scheduleWeekday ?? 5, enabled: t.enabled })
                      }
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" aria-label="Delete" className="text-rose-600" onClick={() => void remove(t)}>
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div>
          <h3 className="mb-3 text-sm font-semibold text-ink-900">Start from a preset</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {data?.presets.map((p) => (
              <button
                key={p.name}
                onClick={() => setForm({ ...EMPTY, name: p.name, command: p.command, scheduleKind: p.scheduleKind, scheduleTime: p.scheduleTime ?? "18:00" })}
                className="rounded-[14px] bg-white p-4 text-left shadow-card transition-shadow hover:shadow-raised"
              >
                <div className="flex items-center justify-between">
                  <p className="font-semibold text-ink-900">{p.name}</p>
                  {p.scheduleKind !== "none" && (
                    <span className="flex items-center gap-1 text-xs text-ink-500">
                      <Clock className="size-3" /> {p.scheduleKind === "weekdays" ? "Weekdays" : p.scheduleKind === "weekly" ? "Weekly" : "Daily"} {p.scheduleTime}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-sm text-ink-500">{p.description}</p>
                <p className="mt-2 font-mono text-xs text-ink-400">{p.command}</p>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="lg:sticky lg:top-24 lg:self-start">
        {form ? (
          <Card className="animate-fade-up space-y-4 p-5">
            <p className="font-semibold text-ink-900">{form.id ? "Edit template" : "New template"}</p>
            <Field label="Name">
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Daily status report" />
            </Field>
            <Field label="Command" hint="Any language. Use {today}, {tomorrow} or {weekday}. They're filled in when the template runs.">
              <Textarea rows={3} value={form.command} onChange={(e) => setForm({ ...form, command: e.target.value })} placeholder="Send my daily status report for {today} to my manager" />
            </Field>
            <Field label="Schedule">
              <select
                value={form.scheduleKind}
                onChange={(e) => setForm({ ...form, scheduleKind: e.target.value as Kind })}
                className="h-10 w-full well rounded-[10px] px-3 text-sm"
              >
                <option value="none">No schedule, I'll run it myself</option>
                <option value="daily">Every day</option>
                <option value="weekdays">Weekdays (Mon–Fri)</option>
                <option value="weekly">Once a week</option>
              </select>
            </Field>
            {form.scheduleKind !== "none" && (
              <div className="grid grid-cols-2 gap-3">
                <Field label="Time">
                  <Input type="time" value={form.scheduleTime} onChange={(e) => setForm({ ...form, scheduleTime: e.target.value })} />
                </Field>
                {form.scheduleKind === "weekly" && (
                  <Field label="Day">
                    <select
                      value={form.scheduleWeekday}
                      onChange={(e) => setForm({ ...form, scheduleWeekday: Number(e.target.value) })}
                      className="h-10 w-full well rounded-[10px] px-3 text-sm"
                    >
                      {DAYS.map((d, i) => (
                        <option key={d} value={i}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
            )}
            {form.scheduleKind !== "none" && (
              <p className="rounded-[10px] bg-paper p-3 text-xs leading-relaxed text-ink-600 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.06)]">
                At this time Inboxly prepares the draft and notifies you (also on Telegram if linked). It is never sent until you approve it.
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setForm(null)}>
                Cancel
              </Button>
              <Button onClick={() => void save()} loading={busy === "save"}>
                Save template
              </Button>
            </div>
          </Card>
        ) : (
          <Card className="p-5 text-sm leading-relaxed text-ink-500">
            <CalendarClock className="mb-3 size-5 text-ink-500" />
            <p className="font-semibold text-ink-900">How scheduled drafts work</p>
            <ol className="mt-2 list-decimal space-y-1.5 pl-4">
              <li>Pick a preset or write a command, e.g. “Send my daily status report for {"{today}"} to my manager”.</li>
              <li>Choose “Weekdays at 18:00”.</li>
              <li>Every weekday at 6 PM a draft is waiting in Drafts. Add today's notes and approve it.</li>
            </ol>
          </Card>
        )}
      </div>
    </div>
  );
}
