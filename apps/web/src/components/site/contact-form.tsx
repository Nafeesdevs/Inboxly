"use client";

import { useState } from "react";
import { CheckCircle2, Send } from "@/components/icons";
import { api, ApiError } from "@/lib/client";
import { Button, Field, Input, Textarea } from "../ui";

export function ContactForm() {
  const [f, setF] = useState({ name: "", email: "", topic: "question", message: "", website: "" });
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setState("sending");
    setError(null);
    try {
      await api("/api/contact", { body: f });
      setState("sent");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong. Please try again.");
      setState("idle");
    }
  };

  if (state === "sent") {
    return (
      <div className="animate-fade-up rounded-[18px] bg-white p-10 text-center shadow-pop">
        <CheckCircle2 className="mx-auto size-12 text-emerald-500" />
        <h2 className="mt-4 text-2xl font-bold text-ink-950">Message sent</h2>
        <p className="mt-2 text-ink-500">Thanks, {f.name.split(" ")[0]}. We'll reply to {f.email}.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-5 rounded-[18px] bg-white p-7 shadow-pop sm:p-9">
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Your name">
          <Input required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" />
        </Field>
        <Field label="Email">
          <Input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" />
        </Field>
      </div>
      <Field label="Topic">
        <select value={f.topic} onChange={(e) => setF({ ...f, topic: e.target.value })} className="h-10 w-full well rounded-[10px] px-3 text-sm">
          <option value="question">Question</option>
          <option value="feedback">Feedback</option>
          <option value="bug">Bug report</option>
          <option value="partnership">Partnership</option>
          <option value="other">Other</option>
        </select>
      </Field>
      <Field label="Message">
        <Textarea required rows={6} minLength={10} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="How can we help?" />
      </Field>
      {/* Honeypot — hidden from people, bots fill it in */}
      <input tabIndex={-1} autoComplete="off" aria-hidden className="hidden" value={f.website} onChange={(e) => setF({ ...f, website: e.target.value })} name="website" />
      {error && <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700 ring-1 ring-rose-200">{error}</p>}
      <Button type="submit" size="lg" className="w-full" loading={state === "sending"}>
        {state !== "sending" && <Send className="size-4" />} Send message
      </Button>
    </form>
  );
}
