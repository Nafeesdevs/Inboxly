"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AlertTriangle, FileWarning, LayoutTemplate, Loader2, Mic, MicOff, Paperclip, SendHorizontal, ShieldAlert, Sparkles, X } from "@/components/icons";
import type { DraftView } from "@/lib/views";
import { api, ApiError } from "@/lib/client";
import { DraftReview } from "./draft-review";
import { Button, Card, cn, Skeleton } from "./ui";

interface UploadChip {
  id: string;
  filename: string;
  lineCount: number;
  suspiciousInstructions: number;
  containsPii: boolean;
  extractionEmpty: boolean;
}

const EXAMPLES = [
  { lang: "Tanglish", text: "@Justin ku naalaiku leave mail anuppu, fever" },
  { lang: "Hinglish", text: "boss ko kal ki meeting ka mail bhejo" },
  { lang: "English", text: "Email Priya Raman: thanks for the quick review. Remind me if no reply in 3 days" },
  { lang: "Tamil", text: "ஜஸ்டின்க்கு நாளை விடுப்பு மெயில் அனுப்பு" },
  { lang: "Spanish", text: "envía un correo a Juan para la reunión de mañana" },
  { lang: "Schedule", text: "@Justin ku naalaiku kaalai 9 mani report anuppu" },
];

const VOICE_LANGS = [
  { code: "en-IN", label: "English" },
  { code: "ta-IN", label: "தமிழ்" },
  { code: "hi-IN", label: "हिन्दी" },
  { code: "ml-IN", label: "മലയാളം" },
  { code: "es-ES", label: "Español" },
];

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

export function Composer({ prefill, hasMailbox }: { prefill?: string; hasMailbox: boolean }) {
  const [text, setText] = useState(prefill ?? "");
  const [uploads, setUploads] = useState<UploadChip[]>([]);
  const [uploading, setUploading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<DraftView[]>([]);
  const [listening, setListening] = useState(false);
  const [voiceLang, setVoiceLang] = useState("en-IN");
  const [voiceSupported, setVoiceSupported] = useState(false);
  const [templates, setTemplates] = useState<{ id: string; name: string; schedule: string }[]>([]);
  const [runningTemplate, setRunningTemplate] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const recRef = useRef<SpeechRec | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    setVoiceSupported(!!(w.SpeechRecognition ?? w.webkitSpeechRecognition));
    api<{ templates: { id: string; name: string; schedule: string }[] }>("/api/templates")
      .then((r) => setTemplates(r.templates))
      .catch(() => undefined);
  }, []);

  const runTemplate = async (id: string) => {
    setRunningTemplate(id);
    setError(null);
    try {
      const draft = await api<DraftView>(`/api/templates/${id}/run`, { body: {} });
      setDrafts((d) => [draft, ...d]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't run the template");
    } finally {
      setRunningTemplate(null);
    }
  };

  const toggleVoice = () => {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = voiceLang;
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      const transcript = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ");
      setText((t) => (t ? `${t} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  };

  const upload = async (file: File) => {
    setUploading(true);
    setError(null);
    try {
      const form = new FormData();
      form.append("file", file);
      const res = await api<UploadChip>("/api/uploads", { form });
      setUploads((u) => [...u, res]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Upload failed");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const submit = async () => {
    if (!text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const draft = await api<DraftView>("/api/commands", { body: { text, uploadIds: uploads.map((u) => u.id) } });
      setDrafts((d) => [draft, ...d]);
      setText("");
      setUploads([]);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong");
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-6">
      <Card className="p-2">
        <div className="well rounded-[12px] p-4">
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-ink-500">
            <Sparkles className="size-4 text-ink-400" /> What should I send? Type in any language.
          </div>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                void submit();
              }
            }}
            rows={3}
            maxLength={4000}
            placeholder="@justin ku naalaiku leave mail anuppu, fever…"
            className="w-full resize-none bg-transparent text-[17px] leading-relaxed text-ink-950 placeholder:text-ink-400 focus:outline-none"
            aria-label="Command"
          />

          {uploads.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-2">
              {uploads.map((u) => (
                <span key={u.id} className="key-paper flex items-center gap-2 rounded-[8px] py-1.5 pr-1.5 pl-3 text-xs">
                  <Paperclip className="size-3.5 text-ink-500" />
                  <span className="font-medium">{u.filename}</span>
                  <span className="text-ink-400">{u.lineCount} lines</span>
                  {u.suspiciousInstructions > 0 && (
                    <span className="flex items-center gap-1 text-rose-600" title="Hidden instructions aimed at AI were found and will be ignored">
                      <ShieldAlert className="size-3.5" /> {u.suspiciousInstructions} hidden instruction{u.suspiciousInstructions > 1 ? "s" : ""}
                    </span>
                  )}
                  {u.containsPii && (
                    <span className="flex items-center gap-1 text-amber-700">
                      <AlertTriangle className="size-3.5" /> sensitive data
                    </span>
                  )}
                  {u.extractionEmpty && (
                    <span className="flex items-center gap-1 text-amber-700">
                      <FileWarning className="size-3.5" /> no text (scanned?)
                    </span>
                  )}
                  <button onClick={() => setUploads((x) => x.filter((y) => y.id !== u.id))} className="rounded-md p-0.5 text-ink-400 hover:bg-ink-100" aria-label="Remove file">
                    <X className="size-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              <input
                ref={fileRef}
                type="file"
                className="hidden"
                accept=".pdf,.docx,.xlsx,.csv,.txt,.md"
                onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])}
              />
              <Button variant="ghost" size="sm" onClick={() => fileRef.current?.click()} loading={uploading} disabled={uploads.length >= 5}>
                {!uploading && <Paperclip className="size-4" />} Attach file
              </Button>
              {voiceSupported && (
                <>
                  <Button variant="ghost" size="sm" onClick={toggleVoice} className={cn(listening && "bg-rose-50 text-rose-700")}>
                    {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />} {listening ? "Stop" : "Speak"}
                  </Button>
                  <select
                    value={voiceLang}
                    onChange={(e) => setVoiceLang(e.target.value)}
                    className="h-8 rounded-lg border-0 bg-transparent text-xs text-ink-500 focus:ring-0"
                    aria-label="Voice language"
                  >
                    {VOICE_LANGS.map((l) => (
                      <option key={l.code} value={l.code}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
            <div className="flex items-center gap-3">
              <span className="hidden text-xs text-ink-400 sm:block">Ctrl + Enter</span>
              <Button onClick={() => void submit()} loading={sending} disabled={!text.trim()}>
                {!sending && <SendHorizontal className="size-4" />} {sending ? "Drafting and checking" : "Draft it"}
              </Button>
            </div>
          </div>
        </div>

        {!text && drafts.length === 0 && (
          <div className="flex flex-wrap gap-2 px-3 pt-3 pb-2">
            {EXAMPLES.map((ex) => (
              <button
                key={ex.text}
                onClick={() => setText(ex.text)}
                className="key-paper group flex items-center gap-2 rounded-[8px] px-3 py-1.5 text-xs text-ink-700"
              >
                <span className="rounded-[4px] bg-ink-100 px-1.5 py-0.5 text-[10px] font-semibold text-ink-500">
                  {ex.lang}
                </span>
                {ex.text}
              </button>
            ))}
          </div>
        )}
      </Card>

      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 flex items-center gap-1.5 text-sm text-ink-500">
          <LayoutTemplate className="size-4 text-ink-400" /> Templates
        </span>
        {templates.slice(0, 6).map((t) => (
          <button
            key={t.id}
            onClick={() => void runTemplate(t.id)}
            disabled={!!runningTemplate}
            title={`${t.schedule}. Click to draft now.`}
            className="key-paper flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-medium text-ink-800 disabled:opacity-60"
          >
            {runningTemplate === t.id && <Loader2 className="size-3 animate-spin" />} {t.name}
          </button>
        ))}
        <Link href="/app/templates" className="rounded-[8px] px-3 py-1.5 text-xs font-medium text-brand-700 hover:bg-brand-50">
          {templates.length ? "Manage" : "Create a template"}
        </Link>
      </div>

      {!hasMailbox && (
        <div className="flex items-center gap-2 rounded-[10px] bg-amber-50 p-3 text-sm text-amber-900 shadow-[inset_0_0_0_1px_var(--color-amber-200)]">
          <AlertTriangle className="size-4" /> You can draft now, but connect Gmail or Outlook in Settings before sending.
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 rounded-[10px] bg-rose-50 p-3 text-sm text-rose-800 shadow-[inset_0_0_0_1px_var(--color-rose-200)]">
          <AlertTriangle className="size-4" /> {error}
        </div>
      )}

      {sending && <DraftingSkeleton />}

      {drafts.map((d) => (
        <DraftReview key={d.id} initial={d} />
      ))}
    </div>
  );
}

const STEPS = ["Reading your command", "Finding the recipients", "Writing the draft", "Checking every fact", "Running the Send Firewall"];

/** A letter-shaped placeholder while the draft is written, naming the step in progress. */
function DraftingSkeleton() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1600);
    return () => clearInterval(t);
  }, []);
  return (
    <Card className="p-6" role="status" aria-live="polite">
      <p className="text-sm font-medium text-ink-700">{STEPS[step]}</p>
      <div className="mt-1 flex gap-1" aria-hidden>
        {STEPS.map((_, i) => (
          <span key={i} className={cn("h-1 flex-1 rounded-full transition-colors duration-500", i <= step ? "bg-ink-900" : "bg-ink-100")} />
        ))}
      </div>
      <div className="mt-6 space-y-3" aria-hidden>
        <Skeleton className="h-3.5 w-1/4" />
        <Skeleton className="h-5 w-2/3" />
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-11/12" />
        <Skeleton className="h-3 w-3/4" />
        <Skeleton className="mt-4 h-3 w-1/5" />
      </div>
    </Card>
  );
}
