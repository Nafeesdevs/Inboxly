/**
 * Multilingual command suite. "Now" is Sunday 15 Nov 2026, 15:30 IST, so:
 *   today = 2026-11-15, tomorrow = 2026-11-16 (Mon), day after = 2026-11-17, next Friday = 2026-11-20.
 * Contacts are the demo contacts (Justin = manager, two Priyas, Karthik, HR Team, Juan, Anjali).
 *
 * Each expectation is scored separately so you can see exactly what breaks per language.
 * Add real commands from your users here — this file is the product's quality bar.
 */
export interface EvalCase {
  id: string;
  /** expected detected language code */
  lang: string;
  command: string;
  expect: {
    /** emails that must be resolved as recipients */
    recipients?: string[];
    /** clarification fields that must be asked: "date" | "recipients" | "recipient" | "fileInstruction" */
    ask?: string[];
    /** YYYY-MM-DD the email is about */
    date?: string;
    /** regex that must match the plan's subject + body points */
    intent?: string;
    /** HH:MM in Asia/Kolkata for scheduled sends */
    sendAtLocal?: string;
    followUpDays?: number;
    outputLanguage?: string;
  };
}

const W = "justin@acme-demo.com";
const K = "karthik.s@gmail-demo.com";
const HR = "hr@acme-demo.com";
const J = "juan@empresa-demo.es";
const A = "anjali.verma@acme-demo.com";
const PR = "priya.raman@acme-demo.com";

export const CASES: EvalCase[] = [
  // ── English ──
  { id: "en-1", lang: "en", command: "Send a leave mail to @justin for tomorrow, I have fever", expect: { recipients: [W], date: "2026-11-16", intent: "leave", outputLanguage: "en" } },
  { id: "en-2", lang: "en", command: "Email Priya Raman: thanks for the quick review", expect: { recipients: [PR], intent: "thank" } },
  { id: "en-3", lang: "en", command: "Ask my manager for a meeting on Friday at 3pm", expect: { recipients: [W], date: "2026-11-20", intent: "meeting" } },
  { id: "en-4", lang: "en", command: "Send the report to anjali.verma@acme-demo.com tomorrow at 9am", expect: { recipients: [A], sendAtLocal: "09:00", intent: "report" } },
  { id: "en-5", lang: "en", command: "Mail Karthik the trip photos link https://photos.example/trip and remind me if no reply in 2 days", expect: { recipients: [K], followUpDays: 2 } },
  { id: "en-6", lang: "en", command: "Write to HR that I will be late today", expect: { recipients: [HR], date: "2026-11-15", intent: "late" } },
  { id: "en-7", lang: "en", command: "send a leave mail for tomorrow", expect: { ask: ["recipients"], date: "2026-11-16" } },
  { id: "en-8", lang: "en", command: "Email @juan in Spanish: thanks for the meeting", expect: { recipients: [J], outputLanguage: "es" } },

  // ── Tanglish (Tamil in English letters, mixed with English) ──
  { id: "ta-Latn-1", lang: "ta-Latn", command: "@justin ku naalaiku leave mail anuppu, fever", expect: { recipients: [W], date: "2026-11-16", intent: "leave", outputLanguage: "en" } },
  { id: "ta-Latn-2", lang: "ta-Latn", command: "@karthik ku inniku late aagum nu sollu", expect: { recipients: [K], date: "2026-11-15", intent: "late" } },
  { id: "ta-Latn-3", lang: "ta-Latn", command: "manager ku friday meeting pathi mail podu", expect: { recipients: [W], date: "2026-11-20", intent: "meeting" } },
  { id: "ta-Latn-4", lang: "ta-Latn", command: "@priya ku thanks mail anuppu", expect: { ask: ["recipient"], intent: "thank" } },
  { id: "ta-Latn-5", lang: "ta-Latn", command: "@justin ku naalaiku kaalai 9 mani report anuppu", expect: { recipients: [W], sendAtLocal: "09:00", intent: "report" } },
  { id: "ta-Latn-6", lang: "ta-Latn", command: "@anjali ku report anuppu, 3 naal la reply varala na nyabagam pannu", expect: { recipients: [A], followUpDays: 3 } },
  { id: "ta-Latn-7", lang: "ta-Latn", command: "HR ku naalai marunaal leave venum nu mail anuppu", expect: { recipients: [HR], date: "2026-11-17", intent: "leave" } },
  { id: "ta-Latn-8", lang: "ta-Latn", command: "@juan ku spanish la thanks mail ezhuthu", expect: { recipients: [J], outputLanguage: "es" } },

  // ── Hinglish (Hindi in English letters, mixed with English) ──
  { id: "hi-Latn-1", lang: "hi-Latn", command: "boss ko kal ki meeting ka mail bhejo", expect: { recipients: [W], ask: ["date"], intent: "meeting" } },
  { id: "hi-Latn-2", lang: "hi-Latn", command: "@karthik ko aaj late hone ka mail bhejo", expect: { recipients: [K], date: "2026-11-15", intent: "late" } },
  { id: "hi-Latn-3", lang: "hi-Latn", command: "HR ko mail bhejo ki mujhe bukhar hai, aaj chutti chahiye", expect: { recipients: [HR], date: "2026-11-15", intent: "leave" } },
  { id: "hi-Latn-4", lang: "hi-Latn", command: "@anjali ko report bhejo aur 2 din mein reply nahi aaya to yaad dilana", expect: { recipients: [A], followUpDays: 2 } },
  { id: "hi-Latn-5", lang: "hi-Latn", command: "@justin ko parso leave ka mail bhejo", expect: { recipients: [W], ask: ["date"] } },
  { id: "hi-Latn-6", lang: "hi-Latn", command: "priya.raman@acme-demo.com ko thank you mail bhejo", expect: { recipients: [PR], intent: "thank" } },
  { id: "hi-Latn-7", lang: "hi-Latn", command: "manager ko somvar ko meeting ka mail bhejo", expect: { recipients: [W], date: "2026-11-16", intent: "meeting" } },
  { id: "hi-Latn-8", lang: "hi-Latn", command: "@juan ko meeting ke liye mail bhejo spanish mein", expect: { recipients: [J], outputLanguage: "es" } },

  // ── Tamil script ──
  { id: "ta-1", lang: "ta", command: "ஜஸ்டின்க்கு நாளை விடுப்பு மெயில் அனுப்பு", expect: { recipients: [W], date: "2026-11-16", intent: "leave" } },
  { id: "ta-2", lang: "ta", command: "அஞ்சலிக்கு நாளை மீட்டிங் மெயில் அனுப்பு", expect: { recipients: [A], date: "2026-11-16", intent: "meeting" } },
  { id: "ta-3", lang: "ta", command: "HR க்கு இன்று விடுப்பு வேண்டும் என்று மெயில் அனுப்பு", expect: { recipients: [HR], date: "2026-11-15", intent: "leave" } },
  { id: "ta-4", lang: "ta", command: "ஜஸ்டின்க்கு நன்றி மெயில் அனுப்பு", expect: { recipients: [W], intent: "thank" } },
  { id: "ta-5", lang: "ta", command: "ஜஸ்டின்க்கு நாளை காலை 9 மணிக்கு அறிக்கை அனுப்பு", expect: { recipients: [W], sendAtLocal: "09:00", intent: "report" } },
  { id: "ta-6", lang: "ta", command: "நாளை விடுப்பு மெயில் அனுப்பு", expect: { ask: ["recipients"], date: "2026-11-16" } },

  // ── Hindi script ──
  { id: "hi-1", lang: "hi", command: "जस्टिन को कल छुट्टी का मेल भेजो", expect: { recipients: [W], ask: ["date"], intent: "leave" } },
  { id: "hi-2", lang: "hi", command: "अंजलि को आज की मीटिंग का मेल भेजो", expect: { recipients: [A], date: "2026-11-15", intent: "meeting" } },
  { id: "hi-3", lang: "hi", command: "HR को मेल भेजो कि मुझे बुखार है, आज छुट्टी चाहिए", expect: { recipients: [HR], date: "2026-11-15", intent: "leave" } },
  { id: "hi-4", lang: "hi", command: "जस्टिन को धन्यवाद का मेल भेजो", expect: { recipients: [W], intent: "thank" } },
  { id: "hi-5", lang: "hi", command: "मेल भेजो कि मैं आज देर से आऊंगा", expect: { ask: ["recipients"], date: "2026-11-15", intent: "late" } },
  { id: "hi-6", lang: "hi", command: "जस्टिन को सोमवार को मीटिंग का मेल भेजो", expect: { recipients: [W], date: "2026-11-16", intent: "meeting" } },

  // ── Spanish ──
  { id: "es-1", lang: "es", command: "envía un correo a Juan para la reunión de mañana", expect: { recipients: [J], date: "2026-11-16", intent: "meeting", outputLanguage: "en" } },
  { id: "es-2", lang: "es", command: "envía un correo a Justin: estoy enfermo, mañana no voy", expect: { recipients: [W], date: "2026-11-16", intent: "not feeling well|fever|leave" } },
  { id: "es-3", lang: "es", command: "escribe un correo a Juan en español dando las gracias", expect: { recipients: [J], outputLanguage: "es", intent: "thank" } },
  { id: "es-4", lang: "es", command: "envía un correo a Anjali con el informe hoy", expect: { recipients: [A], date: "2026-11-15", intent: "report" } },
  { id: "es-5", lang: "es", command: "envía un correo de agradecimiento para la reunión", expect: { ask: ["recipients"] } },
  { id: "es-6", lang: "es", command: "envía un correo a Karthik para la reunión del viernes", expect: { recipients: [K], date: "2026-11-20", intent: "meeting" } },
];
