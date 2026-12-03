"use client";

import type { CSSProperties, ReactNode } from "react";
import { Check, FileText, MessageCircle, Undo2, X } from "../icons";
import { cn } from "../ui";
import { PlayInView } from "./section";

/* Delay helper for staggered, play-on-view animations */
const d = (ms: number): CSSProperties => ({ animationDelay: `${ms}ms` });

function Tile({ title, body, children, className }: { title: string; body: string; children: ReactNode; className?: string }) {
  return (
    <PlayInView className={cn("flex flex-col rounded-[20px] bg-white p-6 shadow-card sm:p-7", className)}>
      <h3 className="text-[21px] leading-snug font-semibold text-ink-950">{title}</h3>
      <p className="mt-2 max-w-md text-[15px] leading-relaxed text-ink-500">{body}</p>
      <div className="mt-6 flex flex-1 flex-col justify-center rounded-[14px] bg-paper p-4 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.06)] sm:p-5">{children}</div>
    </PlayInView>
  );
}

const appear = "play opacity-0 animate-[fade-up_0.5s_cubic-bezier(0.22,1,0.36,1)_forwards]";
const draw = "play origin-left scale-x-0 animate-[grow_0.5s_ease-out_forwards]";

export function Bento() {
  return (
    <div className="grid gap-5 lg:grid-cols-12">
      {/* Fact-Lock */}
      <Tile
        className="lg:col-span-7"
        title="Every fact, traced back to you"
        body="Dates, amounts, names and links in a draft are matched against what you typed, your file, or the email you're answering. Anything the AI made up is flagged and blocks sending."
      >
        <div className="rounded-[10px] bg-white p-4 text-[14px] leading-[1.8] text-ink-700 shadow-card">
          <p>
            Hi Priya, the invoice total is{" "}
            <span className="relative whitespace-nowrap">
              ₹48,500
              <span className={cn(draw, "absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-emerald-500")} style={d(300)} />
            </span>{" "}
            and payment is due on{" "}
            <span className="relative whitespace-nowrap">
              Friday, 4 December
              <span className={cn(draw, "absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-emerald-500")} style={d(800)} />
            </span>
            .{" "}
            <span className={cn("play rounded-[4px] px-0.5 animate-[flag_0.4s_ease-out_forwards]")} style={d(1500)}>
              We also offer a 10% discount.
            </span>
          </p>
        </div>
        <ul className="mt-4 space-y-2 text-[13px]">
          <li className={cn(appear, "flex items-center gap-2 text-ink-700")} style={d(450)}>
            <Check className="size-4 text-emerald-600" /> ₹48,500 matches your command
          </li>
          <li className={cn(appear, "flex items-center gap-2 text-ink-700")} style={d(950)}>
            <Check className="size-4 text-emerald-600" /> Friday, 4 December matches “next friday”
          </li>
          <li className={cn(appear, "flex items-center gap-2 font-medium text-rose-700")} style={d(1650)}>
            <X className="size-4" /> “10% discount” isn't in anything you gave. Remove it or confirm it.
          </li>
        </ul>
      </Tile>

      {/* Send Firewall */}
      <Tile
        className="lg:col-span-5"
        title="Plain code decides what can leave"
        body="Before every send, a firewall written in ordinary code runs its checks. The AI can't talk its way past it."
      >
        <ul className="space-y-2 text-[13px]">
          {["Recipient is in your contacts", "No links you didn't provide", "No new email addresses in the body", "Attachment is the file you chose"].map((t, i) => (
            <li key={t} className={cn(appear, "flex items-center justify-between gap-3 rounded-[8px] bg-white px-3 py-2 shadow-card")} style={d(250 + i * 300)}>
              <span className="text-ink-700">{t}</span>
              <Check className="size-4 shrink-0 text-emerald-600" />
            </li>
          ))}
          <li className={cn(appear, "flex items-center justify-between gap-3 rounded-[8px] bg-rose-50 px-3 py-2 shadow-[inset_0_0_0_1px_var(--color-rose-200)]")} style={d(1500)}>
            <span className="font-medium text-rose-800">PAN number in the body</span>
            <span className="text-xs font-semibold text-rose-700">Blocked</span>
          </li>
        </ul>
      </Tile>

      {/* Any language */}
      <Tile
        className="lg:col-span-5"
        title="Say it in the language you think in"
        body="English, Tanglish, தமிழ், Hinglish, हिन्दी, Español, or a mix of them. Spelling doesn't have to be perfect."
      >
        <div className="relative h-[92px]">
          {[
            ["Tanglish", "naalaiku meeting cancel nu sollu"],
            ["தமிழ்", "நாளை மீட்டிங் ரத்து என்று சொல்"],
            ["Hinglish", "kal ki meeting cancel ho gayi bolo"],
            ["हिन्दी", "कल की मीटिंग रद्द हो गई है"],
          ].map(([lang, text], i) => (
            <div
              key={lang}
              className="play absolute inset-x-0 top-0 flex items-center gap-2 rounded-[10px] bg-white px-3 py-2.5 opacity-0 shadow-card animate-[cycle_8s_ease-in-out_infinite]"
              style={d(i * 2000)}
            >
              <span className="rounded-[5px] bg-ink-100 px-1.5 py-0.5 text-[11px] font-semibold text-ink-600">{lang}</span>
              <span className="truncate text-[14px] text-ink-800">{text}</span>
            </div>
          ))}
          <p className="absolute inset-x-0 bottom-0 text-[14px] text-ink-900">
            <span className="text-ink-400">Becomes </span>“Tomorrow's meeting has been cancelled.”
          </p>
        </div>
      </Tile>

      {/* Part of a file */}
      <Tile
        className="lg:col-span-7"
        title="Send only the part of a file you mean"
        body="“Send the first 10 lines”, “just page 2”, “only the Totals sheet”. PDF, Word, Excel and text files. Hidden instructions inside files are ignored."
      >
        <div className="flex gap-4">
          <div className="w-1/2 rounded-[10px] bg-white p-3 shadow-card">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-500">
              <FileText className="size-3.5" /> q3-report.pdf
            </p>
            {[92, 80, 86, 70, 88, 64, 78].map((w, i) => (
              <div key={i} className="relative my-1.5 h-2 rounded-full bg-ink-100" style={{ width: `${w}%` }}>
                {i < 2 && <span className={cn(draw, "absolute inset-0 rounded-full bg-brand-500/70")} style={d(300 + i * 250)} />}
              </div>
            ))}
          </div>
          <div className="flex-1 self-center text-[13px]">
            <p className="text-ink-500">You said</p>
            <p className="font-medium text-ink-900">“first 2 lines mattum anupu”</p>
            <p className={cn(appear, "mt-3 text-ink-700")} style={d(900)}>
              Lines 1 to 2 go in the email, copied exactly. The rest stays out.
            </p>
          </div>
        </div>
      </Tile>

      {/* Scheduled drafts */}
      <Tile
        className="lg:col-span-7"
        title="Daily drafts, ready when you are"
        body="Save a command once, choose a time, and a fresh draft with today's date is waiting for you. It still needs your approval."
      >
        <div className="grid grid-cols-5 gap-2 text-center text-xs">
          {["Mon", "Tue", "Wed", "Thu", "Fri"].map((day, i) => (
            <div key={day} className="rounded-[10px] bg-white px-2 py-3 shadow-card">
              <p className="font-medium text-ink-500">{day}</p>
              <p className="mt-1 font-semibold text-ink-900 tabular-nums">6:00 PM</p>
              <span
                className={cn("play mx-auto mt-2 block size-2 rounded-full bg-ink-200 animate-[dot_0.3s_ease-out_forwards]")}
                style={{ ...d(300 + i * 220), ["--dot" as string]: i < 3 ? "var(--color-emerald-500)" : i === 3 ? "var(--color-brand-500)" : "var(--color-ink-200)" }}
              />
            </div>
          ))}
        </div>
        <p className={cn(appear, "mt-4 rounded-[10px] bg-white px-3 py-2.5 text-[13px] text-ink-700 shadow-card")} style={d(1400)}>
          <span className="font-semibold text-ink-900">Daily status report</span> for Thursday is drafted and waiting for your OK.
        </p>
      </Tile>

      {/* Inbox summary */}
      <Tile
        className="lg:col-span-5"
        title="Your inbox, summarised in your language"
        body="See what needs you first. Suspicious emails are marked before you open them, and smart replies come with three options."
      >
        <p className={cn(appear, "mb-3 text-[13px] leading-relaxed text-ink-700")} style={d(200)}>
          “Inniki 7 mail vandhuchu. Justin ku reply venum, oru phishing mail iruku, open pannadheenga.”
        </p>
        <ul className="space-y-1.5 text-[13px]">
          {[
            ["Justin: meeting on Thursday?", "Needs reply", "bg-ink-900 text-white"],
            ["Priya: Q3 report attached", "Important", "bg-amber-100 text-amber-800"],
            ["“IT Support”: verify password", "Suspicious", "bg-rose-100 text-rose-800"],
          ].map(([t, tag, c], i) => (
            <li key={t} className={cn(appear, "flex items-center justify-between gap-2 rounded-[8px] bg-white px-3 py-2 shadow-card")} style={d(500 + i * 250)}>
              <span className="truncate text-ink-800">{t}</span>
              <span className={cn("shrink-0 rounded-[5px] px-1.5 py-0.5 text-[11px] font-semibold", c)}>{tag}</span>
            </li>
          ))}
        </ul>
      </Tile>

      {/* Telegram */}
      <Tile
        className="lg:col-span-5"
        title="The same app in Telegram"
        body="Connect with one button. Write, answer questions, change the tone, approve or undo, check your inbox and run templates from your phone."
      >
        <div className="space-y-2 text-[13px]">
          <p className={cn(appear, "ml-auto w-fit max-w-[85%] rounded-[12px] rounded-br-[4px] bg-ink-900 px-3 py-2 text-white")} style={d(200)}>
            priya ku report anupu, first 10 lines
          </p>
          <div className={cn(appear, "w-fit max-w-[90%] rounded-[12px] rounded-bl-[4px] bg-white px-3 py-2 text-ink-700 shadow-card")} style={d(700)}>
            <p className="flex items-center gap-1.5 font-semibold text-ink-900">
              <MessageCircle className="size-3.5" /> Report for Priya
            </p>
            <p className="mt-0.5">Fact-Lock: 3 verified. Firewall: all checks passed.</p>
            <div className="mt-2 flex gap-1.5">
              <span className="key-ink rounded-[6px] px-2 py-1 text-[11px] font-semibold">Approve and send</span>
              <span className="key-paper rounded-[6px] px-2 py-1 text-[11px] font-semibold">Shorter</span>
            </div>
          </div>
          <p className={cn(appear, "w-fit rounded-[12px] rounded-bl-[4px] bg-white px-3 py-2 text-emerald-700 shadow-card")} style={d(1500)}>
            Sent to Priya.
          </p>
        </div>
      </Tile>

      {/* Undo + style */}
      <Tile
        className="lg:col-span-7"
        title="Change your mind, and it learns how you write"
        body="Every approved email waits a few seconds before it leaves, so Undo really works. When you keep making the same edit, Inboxly asks before remembering it."
      >
        <div className="flex flex-wrap items-center gap-4">
          <div className="min-w-[200px] flex-1 rounded-[10px] bg-white p-3 shadow-card">
            <div className="flex items-center justify-between text-[13px]">
              <span className="text-ink-700">Sending to Justin</span>
              <span className="key-paper flex items-center gap-1 rounded-[6px] px-2 py-1 text-[11px] font-semibold">
                <Undo2 className="size-3" /> Undo
              </span>
            </div>
            <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-ink-100">
              <div className="play h-full origin-left rounded-full bg-ink-900 animate-[progress-shrink_6s_linear_infinite]" />
            </div>
          </div>
          <div className={cn(appear, "min-w-[200px] flex-1 rounded-[10px] bg-white p-3 text-[13px] shadow-card")} style={d(700)}>
            <p className="text-ink-500">Learned from 2 of your edits</p>
            <p className="mt-1 font-medium text-ink-900">
              <span className="text-ink-400 line-through decoration-ink-300">Regards,</span> Thanks,
            </p>
          </div>
        </div>
      </Tile>
    </div>
  );
}
