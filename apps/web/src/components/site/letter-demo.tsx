"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { Check, ShieldCheck } from "../icons";
import { cn } from "../ui";

/**
 * Hero demo: a casual command becomes a proper letter, then every fact is traced to its
 * source and stamped. Cycles through three languages. Static final state under reduced motion.
 */

type Seg = string | { fact: number };
interface Example {
  language: string;
  command: string;
  to: string;
  subject: string;
  lines: Seg[][];
  signoff: string[];
  facts: { text: string; source: string }[];
}

const EXAMPLES: Example[] = [
  {
    language: "Tanglish",
    command: "@justin ku naalaiku leave mail anupu, fever",
    to: "Justin",
    subject: "Leave request for Thursday, 26 November",
    lines: [
      ["Hi Justin,"],
      ["I'm writing to request leave tomorrow, ", { fact: 0 }, ", as I'm unwell with a ", { fact: 1 }, "."],
      ["I wanted to let you know in advance so you can plan accordingly. Thank you for understanding."],
    ],
    signoff: ["Regards,", "Jhon"],
    facts: [
      { text: "Thursday, 26 November", source: "from “naalaiku”" },
      { text: "fever", source: "from “fever”" },
      { text: "Justin", source: "your contact @justin" },
    ],
  },
  {
    language: "Hinglish",
    command: "rahul ko bolo meeting friday 3 baje shift ho gayi hai",
    to: "Rahul Mehta",
    subject: "Meeting moved to Friday at 3 PM",
    lines: [
      ["Hi Rahul,"],
      ["A quick update: our meeting has moved to ", { fact: 0 }, "."],
      ["Please let me know if the new time doesn't work for you."],
    ],
    signoff: ["Thanks,", "Jhon"],
    facts: [
      { text: "Friday, 27 November at 3:00 PM", source: "from “friday 3 baje”" },
      { text: "Rahul Mehta", source: "your contact rahul" },
    ],
  },
  {
    language: "Español",
    command: "envía a Carlos la factura de ₹12,000, vence el 30 de noviembre",
    to: "Carlos Ruiz",
    subject: "Invoice of ₹12,000, due 30 November",
    lines: [
      ["Hi Carlos,"],
      ["Please find attached the invoice for ", { fact: 0 }, ", due on ", { fact: 1 }, "."],
      ["Let me know if you have any questions."],
    ],
    signoff: ["Best regards,", "Jhon"],
    facts: [
      { text: "₹12,000", source: "from “₹12,000”" },
      { text: "Monday, 30 November", source: "from “30 de noviembre”" },
      { text: "Carlos Ruiz", source: "your contact Carlos" },
    ],
  },
];

type Phase = "typing" | "reading" | "writing" | "proving" | "done";

export function LetterDemo() {
  const [ex, setEx] = useState(0);
  const [typed, setTyped] = useState(0);
  const [phase, setPhase] = useState<Phase>("typing");
  const [lines, setLines] = useState(0);
  const [proven, setProven] = useState(0);
  const reduced = useRef(false);
  const e = EXAMPLES[ex]!;

  useEffect(() => {
    reduced.current = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced.current) {
      setTyped(e.command.length);
      setLines(e.lines.length + 1);
      setProven(e.facts.length);
      setPhase("done");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (reduced.current) return;
    let t: ReturnType<typeof setTimeout>;
    if (phase === "typing") {
      if (typed < e.command.length) t = setTimeout(() => setTyped((n) => n + 1), 32 + Math.random() * 40);
      else t = setTimeout(() => setPhase("reading"), 450);
    } else if (phase === "reading") {
      t = setTimeout(() => setPhase("writing"), 900);
    } else if (phase === "writing") {
      if (lines <= e.lines.length) t = setTimeout(() => setLines((n) => n + 1), 380);
      else t = setTimeout(() => setPhase("proving"), 350);
    } else if (phase === "proving") {
      if (proven < e.facts.length) t = setTimeout(() => setProven((n) => n + 1), 520);
      else t = setTimeout(() => setPhase("done"), 400);
    } else if (phase === "done") {
      t = setTimeout(() => {
        setEx((i) => (i + 1) % EXAMPLES.length);
        setTyped(0);
        setLines(0);
        setProven(0);
        setPhase("typing");
      }, 4200);
    }
    return () => clearTimeout(t);
  }, [phase, typed, lines, proven, e]);

  const showLetter = phase === "writing" || phase === "proving" || phase === "done";
  const allProven = proven >= e.facts.length && (phase === "proving" || phase === "done");

  return (
    <div className="relative mx-auto w-full max-w-[540px]" aria-label="Example: a short command becomes a verified email">
      {/* The command, typed into a pressed-in field */}
      <div className="well flex items-center gap-3 rounded-[14px] px-4 py-3.5">
        <span className="shrink-0 rounded-[6px] bg-ink-100 px-2 py-0.5 text-xs font-semibold text-ink-600">{e.language}</span>
        <p className="min-w-0 flex-1 truncate font-medium text-ink-900">
          {e.command.slice(0, typed)}
          {phase === "typing" && <span className="ml-px inline-block h-[1.1em] w-[2px] translate-y-[3px] animate-[caret_1s_steps(1)_infinite] bg-ink-900" />}
        </p>
        <span className={cn("shrink-0 rounded-[8px] px-3 py-1.5 text-xs font-semibold transition-colors duration-300", phase === "typing" ? "key-paper text-ink-500" : "key-ink")}>
          Draft it
        </span>
      </div>

      <div className="h-6" aria-hidden>
        {phase === "reading" && (
          <p className="pt-2 text-center text-xs text-ink-400">
            Reading {e.language}, finding {e.to.split(" ")[0]} in your contacts, working out the date
            <span className="animate-[typing_1s_ease-in-out_infinite]">…</span>
          </p>
        )}
      </div>

      {/* The letter: a sheet on a sheet */}
      <div className="relative mt-3">
        <div className="absolute inset-x-4 -bottom-2.5 h-full rounded-[18px] bg-white shadow-card" aria-hidden />
        <div className="relative min-h-[340px] rounded-[18px] bg-white p-6 shadow-raised sm:p-7">
          <div className="flex items-baseline justify-between gap-4 border-b border-ink-100 pb-3 text-sm">
            <p className="text-ink-500">
              To <span className="font-semibold text-ink-900">{showLetter ? <Fact on={proven > e.facts.length - 1 && e.facts.length > 0 && isRecipientFact(e)}>{e.to}</Fact> : "…"}</span>
            </p>
            <p className="truncate text-xs text-ink-400">from your Gmail</p>
          </div>
          <p className={cn("mt-3 font-display text-[19px] leading-snug font-semibold text-ink-950", showLetter ? "opacity-100 transition-opacity duration-500" : "opacity-0")}>
            {e.subject}
          </p>

          <div className="mt-3 space-y-3 text-[15px] leading-[1.65] text-ink-700">
            {e.lines.map((segs, i) => (
              <p key={`${ex}-${i}`} className={cn(lines > i ? "translate-y-0 opacity-100 transition-all duration-500" : "translate-y-1 opacity-0")}>
                {segs.map((s, j) =>
                  typeof s === "string" ? (
                    <Fragment key={j}>{s}</Fragment>
                  ) : (
                    <Fact key={j} on={proven > s.fact}>
                      {e.facts[s.fact]!.text}
                    </Fact>
                  ),
                )}
              </p>
            ))}
            <p className={cn("whitespace-pre-line", lines > e.lines.length ? "opacity-100 transition-opacity duration-500" : "opacity-0")}>{e.signoff.join("\n")}</p>
          </div>

          {/* The stamp */}
          {allProven && (
            <div
              key={`stamp-${ex}`}
              className="pointer-events-none absolute right-6 bottom-7 animate-[stamp_0.5s_cubic-bezier(0.2,1.4,0.4,1)_both] rounded-[10px] border-2 border-emerald-600/80 px-3 py-1.5 text-emerald-700 [transform:rotate(-4deg)]"
              aria-hidden
            >
              <p className="font-display text-[15px] leading-none font-bold tracking-[0.06em]">Verified</p>
              <p className="mt-1 text-[10px] leading-none font-semibold opacity-80">
                {e.facts.length} of {e.facts.length} facts
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Where each fact came from */}
      <ul className="mt-6 space-y-1.5" aria-live="polite">
        {e.facts.map((f, i) => (
          <li
            key={`${ex}-f${i}`}
            className={cn("flex items-center gap-2.5 text-[13px]", proven > i ? "translate-x-0 opacity-100 transition-all duration-500" : "-translate-x-1.5 opacity-0")}
          >
            <span className="grid size-[18px] place-items-center rounded-full bg-emerald-600 text-white">
              <Check className="size-3" strokeWidth={2.2} />
            </span>
            <span className="font-medium text-ink-900">{f.text}</span>
            <span className="text-ink-400">{f.source}</span>
          </li>
        ))}
        <li className={cn("flex items-center gap-2.5 pt-1 text-[13px]", phase === "done" ? "opacity-100 transition-opacity duration-500" : "opacity-0")}>
          <ShieldCheck className="size-[18px] text-ink-700" />
          <span className="text-ink-600">Send Firewall: all 11 checks passed. Waiting for your approval.</span>
        </li>
      </ul>
    </div>
  );
}

function isRecipientFact(e: Example) {
  return e.facts[e.facts.length - 1]!.text === e.to;
}

/** A fact in the letter: underlined in verification green once its source is found. */
function Fact({ on, children }: { on: boolean; children: React.ReactNode }) {
  return (
    <span className="relative whitespace-nowrap">
      <span className={cn("transition-colors duration-300", on && "text-ink-950")}>{children}</span>
      <span
        aria-hidden
        className={cn(
          "absolute inset-x-0 -bottom-0.5 h-[2px] origin-left rounded-full bg-emerald-500 transition-transform duration-500 ease-out",
          on ? "scale-x-100" : "scale-x-0",
        )}
      />
    </span>
  );
}
