import type { SVGProps } from "react";

/**
 * Inboxly's own icon set — drawn on a 20px grid with a 1.5px pen line and round ends,
 * to sit with the stationery look (no third-party icon library).
 * Names mirror what the app used before so imports stay readable.
 */

type IconProps = SVGProps<SVGSVGElement> & { size?: number };

function make(name: string, body: React.ReactNode, opts: { filled?: boolean } = {}) {
  const Icon = ({ size = 20, className, ...props }: IconProps) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill={opts.filled ? "currentColor" : "none"}
      stroke={opts.filled ? "none" : "currentColor"}
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={className}
      {...props}
    >
      {body}
    </svg>
  );
  Icon.displayName = name;
  return Icon;
}

/* ── marks ── */
export const Check = make("Check", <path d="M4.5 10.5l3.5 3.5 7.5-8" />);
export const X = make("X", <path d="M5.5 5.5l9 9M14.5 5.5l-9 9" />);
export const Plus = make("Plus", <path d="M10 4.5v11M4.5 10h11" />);
export const ArrowRight = make("ArrowRight", <path d="M4 10h11.5M11 5.5L15.5 10 11 14.5" />);
export const ArrowLeft = make("ArrowLeft", <path d="M16 10H4.5M9 5.5L4.5 10 9 14.5" />);
export const ChevronDown = make("ChevronDown", <path d="M5.5 8l4.5 4.5L14.5 8" />);
export const Menu = make("Menu", <path d="M3.5 6h13M3.5 10h13M3.5 14h9" />);

export const CheckCircle2 = make("CheckCircle2", <>
  <circle cx="10" cy="10" r="7" />
  <path d="M7 10.3l2 2 4-4.3" />
</>);
export const XCircle = make("XCircle", <>
  <circle cx="10" cy="10" r="7" />
  <path d="M7.7 7.7l4.6 4.6M12.3 7.7l-4.6 4.6" />
</>);
/** A seal: scalloped rim drawn as a 12-point rosette, check inside */
export const BadgeCheck = make("BadgeCheck", <>
  <path d="M10 2.6l1.6 1.3 2-.4.8 1.9 1.9.8-.4 2 1.3 1.6-1.3 1.6.4 2-1.9.8-.8 1.9-2-.4L10 17.4l-1.6-1.3-2 .4-.8-1.9-1.9-.8.4-2L2.6 10l1.3-1.6-.4-2 1.9-.8.8-1.9 2 .4z" />
  <path d="M7.4 10.2l1.8 1.8 3.4-3.6" />
</>);
export const AlertCircle = make("AlertCircle", <>
  <circle cx="10" cy="10" r="7" />
  <path d="M10 6.5v4" />
  <circle cx="10" cy="13.4" r=".4" fill="currentColor" />
</>);
export const Info = make("Info", <>
  <circle cx="10" cy="10" r="7" />
  <path d="M10 9.2v4.3" />
  <circle cx="10" cy="6.6" r=".4" fill="currentColor" />
</>);
export const CircleHelp = make("CircleHelp", <>
  <circle cx="10" cy="10" r="7" />
  <path d="M8.1 8.1a2 2 0 013.8.6c0 1.3-1.9 1.6-1.9 2.8" />
  <circle cx="10" cy="13.9" r=".4" fill="currentColor" />
</>);
export const AlertTriangle = make("AlertTriangle", <>
  <path d="M8.7 3.6a1.5 1.5 0 012.6 0l5.6 9.8a1.5 1.5 0 01-1.3 2.2H4.4a1.5 1.5 0 01-1.3-2.2z" />
  <path d="M10 7.6v3.6" />
  <circle cx="10" cy="13.4" r=".4" fill="currentColor" />
</>);

/* ── mail & writing ── */
export const Mail = make("Mail", <>
  <rect x="2.75" y="4.75" width="14.5" height="10.5" rx="2" />
  <path d="M3.5 6l6.5 4.6L16.5 6" />
</>);
export const MailQuestion = make("MailQuestion", <>
  <path d="M17.25 9V6.75a2 2 0 00-2-2H4.75a2 2 0 00-2 2v6.5a2 2 0 002 2H10" />
  <path d="M3.5 6l6.5 4.6L16.5 6" />
  <path d="M13.2 12.6a1.4 1.4 0 012.7.4c0 .9-1.3 1-1.3 1.9" />
  <circle cx="14.6" cy="16.6" r=".35" fill="currentColor" />
</>);
export const Inbox = make("Inbox", <>
  <path d="M3 11l2-6.25h10L17 11v3.25a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
  <path d="M3 11h4l1 2h4l1-2h4" />
</>);
/** Paper plane */
export const Send = make("Send", <>
  <path d="M17 3L3.5 8.8l5.3 2.2L11 16.5z" />
  <path d="M17 3l-8.2 8" />
</>);
export const SendHorizontal = Send;
/** Pen nib — used where other apps put an "AI sparkle" */
export const Sparkles = make("Sparkles", <>
  <path d="M10 2.75l4.25 6.5-4.25 8-4.25-8z" />
  <path d="M10 9.25v3" />
  <circle cx="10" cy="13.4" r=".5" fill="currentColor" />
</>);
export const PenNib = Sparkles;
export const Pencil = make("Pencil", <>
  <path d="M13.4 3.6a1.8 1.8 0 012.6 2.6L7 15.2l-3.5.9.9-3.5z" />
  <path d="M12 5l3 3" />
</>);
export const PencilLine = make("PencilLine", <>
  <path d="M12.4 3.6a1.8 1.8 0 012.6 2.6L6.5 14.7l-3 .8.8-3z" />
  <path d="M10.5 16.5h6" />
</>);
export const PenLine = PencilLine;
export const PenSquare = make("PenSquare", <>
  <path d="M9 4H5.25a2 2 0 00-2 2v8.75a2 2 0 002 2H14a2 2 0 002-2V11" />
  <path d="M14.2 3.4a1.6 1.6 0 012.3 2.3L10.2 12l-2.7.7.7-2.7z" />
</>);
export const Paperclip = make("Paperclip", <path d="M15.5 9.6l-5.7 5.7a3.4 3.4 0 01-4.8-4.8l6-6a2.3 2.3 0 013.2 3.2l-6 6a1.1 1.1 0 01-1.6-1.6l5.4-5.4" />);
export const FileText = make("FileText", <>
  <path d="M11.5 2.75H5.75a1.5 1.5 0 00-1.5 1.5v11.5a1.5 1.5 0 001.5 1.5h8.5a1.5 1.5 0 001.5-1.5V7z" />
  <path d="M11.5 2.75V7h4.25M7.25 10.5h5.5M7.25 13.5h4" />
</>);
export const FileWarning = make("FileWarning", <>
  <path d="M11.5 2.75H5.75a1.5 1.5 0 00-1.5 1.5v11.5a1.5 1.5 0 001.5 1.5h8.5a1.5 1.5 0 001.5-1.5V7z" />
  <path d="M11.5 2.75V7h4.25M10 9.5v3" />
  <circle cx="10" cy="14.6" r=".4" fill="currentColor" />
</>);
export const BookOpen = make("BookOpen", <>
  <path d="M10 5.5c-1.6-1.2-3.8-1.6-6.75-1.5v11c2.95-.1 5.15.3 6.75 1.5 1.6-1.2 3.8-1.6 6.75-1.5V4C13.8 3.9 11.6 4.3 10 5.5z" />
  <path d="M10 5.5v11" />
</>);
export const LayoutTemplate = make("LayoutTemplate", <>
  <rect x="3" y="3" width="14" height="5" rx="1.5" />
  <rect x="3" y="10.5" width="6" height="6.5" rx="1.5" />
  <path d="M12 11h5M12 14h5M12 17h3" />
</>);
/** Rubber stamp — "verified" */
export const Stamp = make("Stamp", <>
  <path d="M7.5 9.5V8a2.5 2.5 0 115 0v1.5" />
  <path d="M4 12.5a1.5 1.5 0 011.5-1.5h9a1.5 1.5 0 011.5 1.5V14H4z" />
  <path d="M4.5 16.75h11" />
</>);

/* ── people & talk ── */
export const UserRound = make("UserRound", <>
  <circle cx="10" cy="7" r="3.25" />
  <path d="M4 16.5c.8-2.8 3.1-4.25 6-4.25s5.2 1.45 6 4.25" />
</>);
export const UserPlus = make("UserPlus", <>
  <circle cx="8.5" cy="7" r="3.25" />
  <path d="M3 16.5c.75-2.7 2.8-4.25 5.5-4.25 1.2 0 2.3.3 3.2.9M15 11.5v5M12.5 14h5" />
</>);
export const Users = make("Users", <>
  <circle cx="7.5" cy="7.25" r="2.75" />
  <path d="M2.75 16c.6-2.4 2.4-3.75 4.75-3.75s4.15 1.35 4.75 3.75" />
  <path d="M12.6 4.8a2.75 2.75 0 010 4.9M14.2 12.4c1.6.4 2.6 1.6 3.05 3.6" />
</>);
export const MessageSquare = make("MessageSquare", <path d="M4.75 3.75h10.5a1.5 1.5 0 011.5 1.5v7a1.5 1.5 0 01-1.5 1.5H9l-3.75 3v-3h-.5a1.5 1.5 0 01-1.5-1.5v-7a1.5 1.5 0 011.5-1.5z" />);
export const MessageCircle = make("MessageCircle", <path d="M10 3.25c3.9 0 7 2.6 7 5.9 0 3.25-3.1 5.85-7 5.85-.8 0-1.6-.1-2.3-.3L4 16.5l.9-3.1C3.75 12.3 3 10.8 3 9.15c0-3.3 3.1-5.9 7-5.9z" />);
export const Telegram = Send;
export const Hand = make("Hand", <path d="M6.75 10.5V5.25a1.25 1.25 0 012.5 0V9.5V4a1.25 1.25 0 012.5 0v5.5V5a1.25 1.25 0 012.5 0v6.5c0 3.2-2 5.75-5 5.75-2.1 0-3.3-1-4.4-2.7l-1.6-2.6a1.2 1.2 0 012-1.3z" />);
export const Heart = make("Heart", <path d="M10 16.25s-6.25-3.7-6.25-8.1A3.4 3.4 0 0110 6.3a3.4 3.4 0 016.25 1.85c0 4.4-6.25 8.1-6.25 8.1z" />);
export const HeartHandshake = Heart;

/* ── time ── */
export const Clock = make("Clock", <>
  <circle cx="10" cy="10" r="7" />
  <path d="M10 6.25V10l2.5 1.75" />
</>);
export const Timer = make("Timer", <>
  <circle cx="10" cy="11" r="6" />
  <path d="M10 11V8M8 2.75h4M15 5.5l1-1" />
</>);
export const CalendarDays = make("CalendarDays", <>
  <rect x="3" y="4.25" width="14" height="12.5" rx="2" />
  <path d="M3 8h14M6.75 2.75v3M13.25 2.75v3" />
  <circle cx="7" cy="11.25" r=".55" fill="currentColor" />
  <circle cx="10" cy="11.25" r=".55" fill="currentColor" />
  <circle cx="13" cy="11.25" r=".55" fill="currentColor" />
  <circle cx="7" cy="14" r=".55" fill="currentColor" />
  <circle cx="10" cy="14" r=".55" fill="currentColor" />
</>);
export const CalendarClock = make("CalendarClock", <>
  <path d="M17 8.5V6.25a2 2 0 00-2-2H5a2 2 0 00-2 2v8.5a2 2 0 002 2h3.5" />
  <path d="M3 8h14M6.75 2.75v3M13.25 2.75v3" />
  <circle cx="14" cy="14" r="3.25" />
  <path d="M14 12.6V14l1 .7" />
</>);
export const Undo2 = make("Undo2", <path d="M7.5 5L4 8.5 7.5 12M4 8.5h7.5a4 4 0 010 8H9" />);
export const RefreshCw = make("RefreshCw", <>
  <path d="M16 9a6 6 0 00-10.6-3.2L4 7.5M4 11a6 6 0 0010.6 3.2L16 12.5" />
  <path d="M4 3.5v4h4M16 16.5v-4h-4" />
</>);

/* ── safety ── */
export const Lock = make("Lock", <>
  <rect x="4" y="8.75" width="12" height="8.25" rx="2" />
  <path d="M6.75 8.75V6.5a3.25 3.25 0 016.5 0v2.25" />
  <circle cx="10" cy="12.9" r=".7" fill="currentColor" />
</>);
export const ShieldCheck = make("ShieldCheck", <>
  <path d="M10 2.75l5.75 2.1v4.4c0 3.75-2.4 6.6-5.75 8-3.35-1.4-5.75-4.25-5.75-8v-4.4z" />
  <path d="M7.3 10l1.9 1.9 3.6-3.7" />
</>);
export const ShieldAlert = make("ShieldAlert", <>
  <path d="M10 2.75l5.75 2.1v4.4c0 3.75-2.4 6.6-5.75 8-3.35-1.4-5.75-4.25-5.75-8v-4.4z" />
  <path d="M10 7v3.6" />
  <circle cx="10" cy="12.9" r=".4" fill="currentColor" />
</>);
export const Key = make("Key", <>
  <circle cx="7" cy="12.5" r="3.25" />
  <path d="M9.4 10.2L16 3.75M13.25 6.5l2 2M11.5 8.25l1.5 1.5" />
</>);
export const Trash2 = make("Trash2", <>
  <path d="M3.75 5.5h12.5M8 5.5V4a1 1 0 011-1h2a1 1 0 011 1v1.5" />
  <path d="M5.25 5.5l.7 10a1.5 1.5 0 001.5 1.4h5.1a1.5 1.5 0 001.5-1.4l.7-10M8.5 8.75v5M11.5 8.75v5" />
</>);
export const Bug = make("Bug", <>
  <rect x="6.25" y="6.5" width="7.5" height="10" rx="3.75" />
  <path d="M10 9.5v7M7.5 4.5L8.5 6.5M12.5 4.5l-1 2M3.5 10h2.75M13.75 10h2.75M4 15l2.4-1M16 15l-2.4-1" />
</>);

/* ── controls ── */
export const Search = make("Search", <>
  <circle cx="8.75" cy="8.75" r="5" />
  <path d="M12.5 12.5l4 4" />
</>);
export const Settings = make("Settings", <>
  <circle cx="10" cy="10" r="2.5" />
  <path d="M10 2.75v2M10 15.25v2M17.25 10h-2M4.75 10h-2M15.1 4.9l-1.4 1.4M6.3 13.7l-1.4 1.4M15.1 15.1l-1.4-1.4M6.3 6.3L4.9 4.9" />
  <circle cx="10" cy="10" r="5.25" />
</>);
export const SlidersHorizontal = make("SlidersHorizontal", <>
  <path d="M3 6h7M14 6h3M3 14h3M10 14h7" />
  <circle cx="12" cy="6" r="2" />
  <circle cx="8" cy="14" r="2" />
</>);
export const Bell = make("Bell", <>
  <path d="M5 8.5a5 5 0 0110 0c0 3.75 1.5 5 1.5 5h-13S5 12.25 5 8.5z" />
  <path d="M8.5 16.25a1.6 1.6 0 003 0" />
</>);
export const LogOut = make("LogOut", <>
  <path d="M8 16.25H5.25a1.5 1.5 0 01-1.5-1.5v-9.5a1.5 1.5 0 011.5-1.5H8" />
  <path d="M12.5 6.25L16.25 10l-3.75 3.75M16.25 10H8" />
</>);
export const Play = make("Play", <path d="M6.5 4.5v11l9-5.5z" />);
export const Mic = make("Mic", <>
  <rect x="7.25" y="2.75" width="5.5" height="9" rx="2.75" />
  <path d="M4.5 9.5a5.5 5.5 0 0011 0M10 15v2.25" />
</>);
export const MicOff = make("MicOff", <>
  <path d="M12.75 8.5V5.5a2.75 2.75 0 00-5.2-1.25M7.25 7.75V9a2.75 2.75 0 004.6 2" />
  <path d="M4.5 9.5a5.5 5.5 0 009.4 3.9M15.5 9.5c0 .5-.1 1-.2 1.5M10 15v2.25M3 3l14 14" />
</>);
export const Loader2 = make("Loader2", <path d="M10 3a7 7 0 107 7" />);
export const Spinner = Loader2;

/* ── data & system ── */
export const Activity = make("Activity", <path d="M2.75 10h3l2-5 4 10 2-5h3.5" />);
export const BarChart3 = make("BarChart3", <path d="M3.5 16.5h13M6 13.5v-4M10 13.5V5.5M14 13.5v-6.5" />);
export const Globe2 = make("Globe2", <>
  <circle cx="10" cy="10" r="7" />
  <path d="M3 10h14M10 3c1.9 1.9 2.8 4.25 2.8 7s-.9 5.1-2.8 7c-1.9-1.9-2.8-4.25-2.8-7S8.1 4.9 10 3z" />
</>);
export const Brain = make("Brain", <>
  <path d="M8.5 4.25a2.25 2.25 0 00-4 1.5 2.5 2.5 0 00-.75 4.25 2.5 2.5 0 001.5 4 2.25 2.25 0 004 .75V4.25z" />
  <path d="M11.5 4.25a2.25 2.25 0 014 1.5 2.5 2.5 0 01.75 4.25 2.5 2.5 0 01-1.5 4 2.25 2.25 0 01-4 .75V4.25z" />
</>);
export const Lightbulb = make("Lightbulb", <>
  <path d="M7.25 13.25c0-1.6-2.25-2.7-2.25-5.5a5 5 0 0110 0c0 2.8-2.25 3.9-2.25 5.5z" />
  <path d="M7.75 16.25h4.5" />
</>);
export const Code2 = make("Code2", <path d="M7 6l-4 4 4 4M13 6l4 4-4 4M11.25 4.5l-2.5 11" />);
export const Cpu = make("Cpu", <>
  <rect x="5" y="5" width="10" height="10" rx="1.75" />
  <rect x="8" y="8" width="4" height="4" rx=".75" />
  <path d="M8 2.75V5M12 2.75V5M8 15v2.25M12 15v2.25M2.75 8H5M2.75 12H5M15 8h2.25M15 12h2.25" />
</>);
export const Database = make("Database", <>
  <ellipse cx="10" cy="5" rx="6" ry="2.25" />
  <path d="M4 5v10c0 1.25 2.7 2.25 6 2.25s6-1 6-2.25V5M4 10c0 1.25 2.7 2.25 6 2.25s6-1 6-2.25" />
</>);
export const Server = make("Server", <>
  <rect x="3" y="3.25" width="14" height="5.5" rx="1.5" />
  <rect x="3" y="11.25" width="14" height="5.5" rx="1.5" />
  <circle cx="6" cy="6" r=".55" fill="currentColor" />
  <circle cx="6" cy="14" r=".55" fill="currentColor" />
</>);
export const FlaskConical = make("FlaskConical", <path d="M8 2.75h4M8.5 2.75v5L4 15.4a1.2 1.2 0 001 1.85h10a1.2 1.2 0 001-1.85L11.5 7.75v-5M6 12.5h8" />);
export const PlugZap = make("PlugZap", <>
  <path d="M7 2.75v3.5M13 2.75v3.5M5 6.25h10v2.5a5 5 0 01-10 0z" />
  <path d="M10 13.75v3.5" />
</>);

export const UserCheck = make("UserCheck", <>
  <circle cx="8.5" cy="7" r="3.25" />
  <path d="M3 16.5c.75-2.7 2.8-4.25 5.5-4.25 1.2 0 2.3.3 3.2.9M12.75 14l1.6 1.6 3.15-3.35" />
</>);
export const UserRoundSearch = make("UserRoundSearch", <>
  <circle cx="8.5" cy="7" r="3.25" />
  <path d="M3 16.5c.75-2.7 2.8-4.25 5.5-4.25.7 0 1.3.1 1.9.3" />
  <circle cx="14.25" cy="13.75" r="2.25" />
  <path d="M15.9 15.4l1.6 1.6" />
</>);
export const Repeat = make("Repeat", <path d="M14 3l2.5 2.5L14 8M16.5 5.5H7a3.5 3.5 0 00-3.5 3.5v.5M6 17l-2.5-2.5L6 12M3.5 14.5H13a3.5 3.5 0 003.5-3.5v-.5" />);
export const MessageSquareQuote = MessageSquare;
