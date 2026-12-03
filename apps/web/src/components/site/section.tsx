"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Reveal } from "../reveal";
import { cn } from "../ui";

export function SectionHeading({ title, body, center = false, className }: { title: ReactNode; body?: ReactNode; center?: boolean; className?: string }) {
  return (
    <Reveal className={cn("max-w-[36rem]", center && "mx-auto text-center", className)}>
      <h2 className="text-[34px] leading-[1.08] font-semibold text-ink-950 sm:text-[44px]">{title}</h2>
      {body && <p className="mt-4 text-[17px] leading-relaxed text-ink-500">{body}</p>}
    </Reveal>
  );
}

export function PageHero({ title, body, kicker }: { title: ReactNode; body: ReactNode; kicker?: string }) {
  return (
    <section className="border-b border-ink-200/70">
      <div className="mx-auto max-w-6xl px-5 pt-16 pb-14 sm:px-8 sm:pt-24 sm:pb-20">
        {kicker && <p className="mb-4 animate-fade-up text-sm font-medium text-ink-500">{kicker}</p>}
        <h1 className="max-w-3xl animate-fade-up text-[42px] leading-[1.04] font-semibold text-ink-950 [animation-delay:60ms] sm:text-[60px]">{title}</h1>
        <p className="mt-5 max-w-2xl animate-fade-up text-[18px] leading-relaxed text-ink-500 [animation-delay:120ms]">{body}</p>
      </div>
    </section>
  );
}

/** Sets data-play="true" once visible, so CSS micro-animations inside start on screen, not off it. */
export function PlayInView({ children, className, once = true }: { children: ReactNode; className?: string; once?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return setPlay(true);
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setPlay(true);
          if (once) io.disconnect();
        } else if (!once) setPlay(false);
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [once]);
  return (
    <div ref={ref} data-play={play} className={className}>
      {children}
    </div>
  );
}
