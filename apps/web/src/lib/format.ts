export const LANGUAGE_LABELS: Record<string, string> = {
  en: "English",
  "ta-Latn": "Tanglish",
  "hi-Latn": "Hinglish",
  "ml-Latn": "Manglish",
  ta: "Tamil",
  hi: "Hindi",
  ml: "Malayalam",
  te: "Telugu",
  kn: "Kannada",
  bn: "Bengali",
  es: "Spanish",
  fr: "French",
  de: "German",
  ar: "Arabic",
  ja: "Japanese",
  zh: "Chinese",
  ko: "Korean",
  ru: "Russian",
};

export const languageLabel = (code: string | null | undefined) => (code ? (LANGUAGE_LABELS[code] ?? code) : "Unknown");

export function timeAgo(iso: string): string {
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export function formatDateTime(iso: string, timeZone?: string): string {
  return new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone }).format(new Date(iso));
}

export const STATE_LABELS: Record<string, { label: string; tone: "gray" | "violet" | "amber" | "green" | "red" | "blue" }> = {
  DRAFTING: { label: "Drafting", tone: "gray" },
  NEEDS_CLARIFICATION: { label: "Needs your answer", tone: "amber" },
  READY_FOR_REVIEW: { label: "Ready to review", tone: "violet" },
  APPROVED: { label: "Approved", tone: "blue" },
  QUEUED: { label: "Queued", tone: "blue" },
  RETRYING: { label: "Retrying", tone: "amber" },
  SENT: { label: "Sent", tone: "green" },
  FAILED: { label: "Failed", tone: "red" },
  DEAD: { label: "Failed", tone: "red" },
  CANCELLED: { label: "Cancelled", tone: "gray" },
};
