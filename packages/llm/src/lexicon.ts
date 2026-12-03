/**
 * Small multilingual lexicon used by the offline mock and by deterministic
 * ambiguity rules in core. Romanized code-mixed forms (Tanglish, Hinglish)
 * are first-class: they are how most Indian users actually type.
 */

export interface LanguageMarker {
  code: string;
  label: string;
  codeMixed: boolean;
  words: string[];
}

export const ROMANIZED_MARKERS: LanguageMarker[] = [
  {
    code: "ta-Latn",
    label: "Tanglish (Tamil + English)",
    codeMixed: true,
    words: [
      "ku", "kku", "anuppu", "anupu", "anuppunga", "naalaiku", "nalaiku", "naalai", "inniku", "innaiku", "nethu",
      "panni", "pannu", "pannunga", "sollu", "sollunga", "irukku", "iruku", "venum", "vendam", "mattum", "maatum",
      "la", "nu", "kaalai", "saayangalam", "mani", "illa", "enakku", "unakku", "avangaluku", "ezhuthu", "ezhudhu",
      "podu", "poduu", "kudu", "thaa", "paathu", "vaanga", "romba", "konjam", "appuram", "marunaal", "vaaram",
    ],
  },
  {
    code: "hi-Latn",
    label: "Hinglish (Hindi + English)",
    codeMixed: true,
    words: [
      "ko", "bhejo", "bhej", "bhejna", "kal", "parso", "aaj", "hai", "hain", "karo", "kar", "nahi", "nahin", "mein",
      "ka", "ki", "ke", "liye", "chahiye", "likho", "likh", "batao", "bolo", "mujhe", "unko", "subah", "shaam",
      "baje", "agle", "hafte", "bukhar", "chutti", "zaroor", "jaldi",
    ],
  },
  {
    code: "ml-Latn",
    label: "Manglish (Malayalam + English)",
    codeMixed: true,
    words: ["nu", "ayakku", "ayakkuka", "naale", "innu", "venam", "venda", "ezhuthu", "parayu", "cheyyu", "kittum"],
  },
  {
    code: "es",
    label: "Spanish",
    codeMixed: false,
    words: ["enviar", "envía", "envia", "correo", "mañana", "manana", "hoy", "por", "favor", "para", "el", "la", "que", "reunión", "escribe"],
  },
  {
    code: "fr",
    label: "French",
    codeMixed: false,
    words: ["envoie", "envoyer", "demain", "aujourd'hui", "pour", "le", "la", "les", "réunion", "écris", "merci", "courriel"],
  },
  {
    code: "de",
    label: "German",
    codeMixed: false,
    words: ["schick", "schicke", "morgen", "heute", "bitte", "für", "der", "die", "das", "besprechung", "schreib"],
  },
];

/** Unicode script ranges → language when the text is written in a native script. */
export const SCRIPT_RANGES: { code: string; label: string; re: RegExp }[] = [
  { code: "ta", label: "Tamil", re: /[஀-௿]/ },
  { code: "hi", label: "Hindi", re: /[ऀ-ॿ]/ },
  { code: "ml", label: "Malayalam", re: /[ഀ-ൿ]/ },
  { code: "te", label: "Telugu", re: /[ఀ-౿]/ },
  { code: "kn", label: "Kannada", re: /[ಀ-೿]/ },
  { code: "bn", label: "Bengali", re: /[ঀ-৿]/ },
  { code: "ar", label: "Arabic", re: /[؀-ۿ]/ },
  { code: "ja", label: "Japanese", re: /[぀-ヿ]/ },
  { code: "zh", label: "Chinese", re: /[一-鿿]/ },
  { code: "ko", label: "Korean", re: /[가-힯]/ },
  { code: "ru", label: "Russian", re: /[Ѐ-ӿ]/ },
];

/** Relative-day words. offset = days from today; ambiguous = needs clarification. */
export interface DayWord {
  word: string;
  offset: number;
  ambiguous?: { options: { label: string; offset: number }[]; reason: string };
}

export const DAY_WORDS: DayWord[] = [
  // English
  { word: "today", offset: 0 },
  { word: "tomorrow", offset: 1 },
  { word: "tmrw", offset: 1 },
  { word: "day after tomorrow", offset: 2 },
  { word: "yesterday", offset: -1 },
  // Tanglish / Tamil
  { word: "inniku", offset: 0 },
  { word: "innaiku", offset: 0 },
  { word: "indru", offset: 0 },
  { word: "naalaiku", offset: 1 },
  { word: "nalaiku", offset: 1 },
  { word: "naalai", offset: 1 },
  { word: "naalai marunaal", offset: 2 },
  { word: "nethu", offset: -1 },
  { word: "நாளை", offset: 1 },
  { word: "இன்று", offset: 0 },
  { word: "நேற்று", offset: -1 },
  // Hinglish / Hindi — "kal" and "parso" are genuinely ambiguous
  { word: "aaj", offset: 0 },
  { word: "आज", offset: 0 },
  {
    word: "kal",
    offset: 1,
    ambiguous: {
      reason: "In Hindi, \"kal\" means both yesterday and tomorrow.",
      options: [
        { label: "Tomorrow", offset: 1 },
        { label: "Yesterday", offset: -1 },
      ],
    },
  },
  {
    word: "कल",
    offset: 1,
    ambiguous: {
      reason: "In Hindi, \"कल\" means both yesterday and tomorrow.",
      options: [
        { label: "Tomorrow", offset: 1 },
        { label: "Yesterday", offset: -1 },
      ],
    },
  },
  {
    word: "parso",
    offset: 2,
    ambiguous: {
      reason: "In Hindi, \"parso\" means both the day after tomorrow and the day before yesterday.",
      options: [
        { label: "Day after tomorrow", offset: 2 },
        { label: "Day before yesterday", offset: -2 },
      ],
    },
  },
  // Malayalam (romanized)
  { word: "naale", offset: 1 },
  { word: "innu", offset: 0 },
  // Spanish / French / German
  { word: "hoy", offset: 0 },
  { word: "mañana", offset: 1 },
  { word: "manana", offset: 1 },
  { word: "pasado mañana", offset: 2 },
  { word: "aujourd'hui", offset: 0 },
  { word: "demain", offset: 1 },
  { word: "après-demain", offset: 2 },
  { word: "heute", offset: 0 },
  { word: "morgen", offset: 1 },
  { word: "übermorgen", offset: 2 },
];

export const WEEKDAYS: Record<string, number> = {
  sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6,
  sun: 0, mon: 1, tue: 2, tues: 2, wed: 3, thu: 4, thur: 4, thurs: 4, fri: 5, sat: 6,
  // Tamil romanized
  nyayiru: 0, thingal: 1, sevvai: 2, budhan: 3, viyazhan: 4, velli: 5, sani: 6,
  // Hindi romanized
  ravivar: 0, somvar: 1, mangalvar: 2, budhvar: 3, guruvar: 4, shukravar: 5, shanivar: 6,
  // Spanish / French
  lunes: 1, martes: 2, "miércoles": 3, jueves: 4, viernes: 5, "sábado": 6, domingo: 0,
  lundi: 1, mardi: 2, mercredi: 3, jeudi: 4, vendredi: 5, samedi: 6, dimanche: 0,
  // Native scripts
  "ஞாயிறு": 0, "திங்கள்": 1, "செவ்வாய்": 2, "புதன்": 3, "வியாழன்": 4, "வெள்ளி": 5, "சனி": 6,
  "रविवार": 0, "सोमवार": 1, "मंगलवार": 2, "बुधवार": 3, "गुरुवार": 4, "शुक्रवार": 5, "शनिवार": 6,
};

/** Email intent keywords across languages → canonical intent. */
export const INTENTS: { intent: string; subject: string; words: string[] }[] = [
  { intent: "leave", subject: "Leave request", words: ["leave", "chutti", "chhutti", "leave letter", "vidumurai", "permiso", "congé", "urlaub", "off", "day off", "விடுப்பு", "छुट्टी"] },
  { intent: "sick", subject: "Sick leave", words: ["fever", "sick", "unwell", "bukhar", "kaichal", "juram", "illness", "fiebre", "enfermo", "enferma", "malade", "krank", "காய்ச்சல்", "बुखार"] },
  { intent: "late", subject: "Running late", words: ["late", "delay", "late aaguthu", "der", "retard", "tarde", "verspätet", "தாமதம்", "தாமதமாக", "देर"] },
  { intent: "meeting", subject: "Meeting request", words: ["meeting", "meet", "call", "sync", "reunión", "réunion", "besprechung", "baithak", "மீட்டிங்", "கூட்டம்", "मीटिंग", "बैठक"] },
  { intent: "report", subject: "Report", words: ["report", "status", "update", "summary", "informe", "rapport", "bericht", "அறிக்கை", "रिपोर्ट"] },
  { intent: "thanks", subject: "Thank you", words: ["thanks", "thank", "nandri", "shukriya", "dhanyavad", "gracias", "merci", "danke", "நன்றி", "धन्यवाद"] },
  { intent: "followup", subject: "Following up", words: ["follow up", "follow-up", "reminder", "remind", "nyabagam"] },
  { intent: "apology", subject: "Apologies", words: ["sorry", "apologize", "apology", "maafi", "mannikkavum", "perdón", "désolé", "entschuldigung"] },
];

/** Words that signal how to treat an attached file. */
export const LINE_WORDS = ["lines", "line", "vari", "variga", "lignes", "líneas", "zeilen", "पंक्तियाँ", "வரி"];
export const SUMMARY_WORDS = ["summary", "summarize", "summarise", "summarise", "short ah", "surukkam", "saransh", "resumen", "résumé", "zusammenfassung", "சுருக்கம்"];
export const FIRST_WORDS = ["first", "top", "mudhal", "modhal", "pehle", "primeras", "premières", "ersten", "முதல்"];
