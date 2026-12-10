import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from "react";
import { Loader2 } from "./icons";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "success";
type ButtonSize = "sm" | "md" | "lg";

/* Raised keys (skeuomorphic): ink for the main action, paper for the rest. */
const buttonVariants: Record<ButtonVariant, string> = {
  primary: "key-ink disabled:opacity-45",
  secondary: "key-paper disabled:text-ink-400",
  ghost: "text-ink-700 hover:bg-ink-900/[0.05] disabled:text-ink-300",
  danger: "key-ink !bg-rose-600 hover:!bg-rose-700 disabled:opacity-45",
  success: "key-ink !bg-emerald-600 hover:!bg-emerald-700 disabled:opacity-45",
};
const buttonSizes: Record<ButtonSize, string> = {
  sm: "h-8 px-3 text-[13px] gap-1.5 rounded-[8px]",
  md: "h-10 px-4 text-sm gap-2 rounded-[10px]",
  lg: "h-12 px-6 text-[15px] gap-2 rounded-[12px]",
};
const buttonBase = "inline-flex items-center justify-center font-semibold tracking-[-0.005em] transition-[background-color,box-shadow,transform,color] duration-150 select-none";

/** For links that should look like buttons (never nest a <button> inside an <a>). */
export function buttonStyles({ variant = "primary", size = "md", className }: { variant?: ButtonVariant; size?: ButtonSize; className?: string } = {}) {
  return cn(buttonBase, buttonVariants[variant], buttonSizes[size], className);
}

export function Button({
  variant = "primary",
  size = "md",
  loading,
  className,
  children,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; loading?: boolean }) {
  return (
    <button className={cn(buttonBase, "disabled:cursor-not-allowed", buttonVariants[variant], buttonSizes[size], className)} disabled={disabled || loading} {...props}>
      {loading && <Loader2 className="size-4 animate-spin" />}
      {children}
    </button>
  );
}

/** A sheet of paper on the desk. */
export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[14px] bg-white shadow-card", className)} {...props} />;
}

export function CardHeader({ title, subtitle, action, icon }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-ink-100 px-5 py-4">
      <div className="flex items-start gap-3">
        {icon && <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-[8px] bg-ink-50 text-ink-700 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.08)]">{icon}</div>}
        <div>
          <h3 className="font-sans text-[15px] font-semibold tracking-[-0.01em] text-ink-900">{title}</h3>
          {subtitle && <p className="mt-0.5 text-sm text-ink-500">{subtitle}</p>}
        </div>
      </div>
      {action}
    </div>
  );
}

type Tone = "gray" | "violet" | "amber" | "green" | "red" | "blue";
/* Quiet labels: tinted paper with an ink rim. Colour only where it carries meaning. */
const tones: Record<Tone, string> = {
  gray: "bg-ink-100 text-ink-700",
  violet: "bg-brand-50 text-brand-700",
  blue: "bg-brand-50 text-brand-700",
  amber: "bg-amber-50 text-amber-800",
  green: "bg-emerald-50 text-emerald-700",
  red: "bg-rose-50 text-rose-700",
};

export function Badge({ tone = "gray", className, children }: { tone?: Tone; className?: string; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-[6px] px-1.5 py-0.5 text-xs font-medium shadow-[inset_0_0_0_1px_rgb(26_34_56/0.06)]", tones[tone], className)}>
      {children}
    </span>
  );
}

const fieldBase =
  "well w-full rounded-[10px] text-sm text-ink-900 placeholder:text-ink-400 transition-shadow focus:outline-none focus:shadow-[inset_0_1px_2px_rgb(26_34_56/0.07),inset_0_0_0_1px_var(--color-brand-500),0_0_0_3px_var(--color-brand-100)]";

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(fieldBase, "h-10 px-3", className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(fieldBase, "px-3 py-2.5 leading-relaxed", className)} {...props} />;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-ink-800">{label}</span>
      {children}
      {hint && <span className="block text-xs leading-relaxed text-ink-500">{hint}</span>}
    </label>
  );
}

/** Physical toggle: a recessed track with a raised knob. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
  className,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-6 w-11 shrink-0 rounded-full transition-colors duration-200 disabled:opacity-50",
        checked ? "bg-ink-900 shadow-[inset_0_1px_2px_rgb(0_0_0/0.35)]" : "bg-ink-200 shadow-[inset_0_1px_2px_rgb(26_34_56/0.18)]",
        className,
      )}
    >
      <span
        className={cn(
          "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow-[0_1px_2px_rgb(26_34_56/0.3),inset_0_-1px_0_rgb(26_34_56/0.08)] transition-transform duration-200",
          checked && "translate-x-5",
        )}
      />
    </button>
  );
}

/** Placeholder block shown while content loads. */
export function Skeleton({ className }: { className?: string }) {
  return <span aria-hidden className={cn("skeleton block h-4", className)} />;
}

/** A few skeleton rows shaped like a list of items. */
export function SkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("divide-y divide-ink-100", className)} role="status" aria-label="Loading">
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-start gap-3 px-5 py-4">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-1/3" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-3 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, body, action }: { icon: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 grid size-11 place-items-center rounded-[12px] bg-ink-50 text-ink-600 shadow-[inset_0_0_0_1px_rgb(26_34_56/0.08)]">{icon}</div>
      <p className="font-semibold text-ink-900">{title}</p>
      <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-500">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Stat({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-ink-500">{label}</p>
        {icon && <span className="text-ink-400">{icon}</span>}
      </div>
      <p className="mt-2 font-display text-[32px] leading-none font-semibold text-ink-950 tabular-nums">{value}</p>
      {hint && <p className="mt-2 text-xs text-ink-500">{hint}</p>}
    </Card>
  );
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: string; action?: ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-[28px] leading-tight font-semibold text-ink-950">{title}</h1>
        {subtitle && <p className="mt-1.5 text-[15px] leading-relaxed text-ink-500">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

/** Segmented control: a recessed track; the chosen option sits up as a raised key. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  className,
}: {
  options: { value: T; label: ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  size?: "sm" | "md";
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("well inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[10px] p-[3px] [scrollbar-width:none]", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "shrink-0 rounded-[7px] font-medium whitespace-nowrap transition-[color,box-shadow,background-color] duration-150",
              size === "sm" ? "px-2.5 py-1 text-xs" : "px-3 py-1.5 text-[13px]",
              active ? "key-paper text-ink-950" : "text-ink-500 hover:text-ink-900",
            )}
          >
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
