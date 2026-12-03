import type { BlastRadius, FirewallFinding, Recipient } from "@inboxly/shared";
import { looksLikeInjection } from "@inboxly/llm";
import { scanPii } from "./pii";

/**
 * SEND FIREWALL — the last gate before an email can be approved.
 * Pure function, no AI, no I/O: given the draft and what the user actually typed,
 * decide what blocks, what needs confirmation, and what is informational.
 *
 *  block   → Send button disabled until the user edits the draft
 *  confirm → user must tick an explicit acknowledgement
 *  info    → shown on the blast-radius card
 */

export interface FirewallInput {
  senderEmail: string;
  to: Recipient[];
  cc: Recipient[];
  subject: string;
  body: string;
  attachments: { filename: string; sizeBytes: number; containsPii?: boolean }[];
  /** the raw command the user typed — the only trusted source of addresses and links */
  userCommand: string;
  /** emails of the user's contacts (lowercase) */
  knownContactEmails: Set<string>;
  /** emails the user has sent to before (lowercase) */
  previouslyEmailed: Set<string>;
  /** sends by this user in the last 24h */
  sentLast24h: number;
  dailyLimit: number;
  /** claims Fact-Lock could not verify and the user has not approved */
  unverifiedClaims: number;
  /** suspicious instructions the Reader found in uploads */
  suspiciousInstructions: string[];
}

export interface FirewallResult {
  passed: boolean;
  findings: FirewallFinding[];
  blastRadius: BlastRadius;
}

const EMAIL_RE = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
const URL_RE = /\bhttps?:\/\/[^\s)>\]"']+/gi;
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;
const RISKY_EXTENSIONS = /\.(exe|bat|cmd|scr|js|vbs|ps1|msi|jar|apk|dll|com|hta|lnk)$/i;

export function domainOf(email: string): string {
  return email.split("@")[1]?.toLowerCase() ?? "";
}

export function runFirewall(input: FirewallInput): FirewallResult {
  const findings: FirewallFinding[] = [];
  const add = (rule: string, severity: FirewallFinding["severity"], message: string) => findings.push({ rule, severity, message });

  const all = [...input.to, ...input.cc];
  const commandLower = input.userCommand.toLowerCase();
  const senderDomain = domainOf(input.senderEmail);

  // R1 — must have at least one recipient
  if (!input.to.length) add("no_recipient", "block", "No recipient. Tell me who this email is for.");

  // R2 — recipient provenance: every address must come from contacts or be typed by the user
  for (const r of all) {
    const e = r.email.toLowerCase();
    const typed = commandLower.includes(e);
    const known = input.knownContactEmails.has(e);
    if (!typed && !known) {
      add(
        "recipient_provenance",
        "block",
        `${r.email} is not in your contacts and you did not type it. Inboxly never sends to an address the AI came up with.`,
      );
    } else if (typed && !known) {
      // Typed but not a contact: could be pasted text containing an attacker's address. Make the user look at it.
      add("new_typed_address", "confirm", `${r.email} isn't in your contacts. Confirm this is the right address.`);
    } else if (r.resolvedBy === "contact_fuzzy") {
      add("fuzzy_recipient", "confirm", `"${r.name}" <${r.email}> was matched by a similar name. Confirm it's the right person.`);
    }
  }

  // R3 — addresses appearing in the BODY that the user never typed (classic exfiltration pattern)
  const bodyEmails = new Set((input.body.match(EMAIL_RE) ?? []).map((e) => e.toLowerCase()));
  for (const e of bodyEmails) {
    if (!commandLower.includes(e) && !input.knownContactEmails.has(e) && e !== input.senderEmail.toLowerCase()) {
      add("unknown_address_in_body", "block", `The email body mentions ${e}, which you never provided.`);
    }
  }

  // R4 — links must come from the user
  const links = new Set((input.body.match(URL_RE) ?? []).map((u) => u.replace(/[.,;:]+$/, "")));
  for (const link of links) {
    if (!commandLower.includes(link.toLowerCase())) {
      add("untrusted_link", "block", `The draft contains a link you didn't provide: ${link}`);
    }
  }

  // R5 — external domains and first-time recipients
  const externalDomains = [...new Set(all.map((r) => domainOf(r.email)).filter((d) => d && d !== senderDomain))];
  const firstTime = all.filter((r) => !input.previouslyEmailed.has(r.email.toLowerCase())).map((r) => r.email);
  if (firstTime.length) add("first_time_recipient", "info", `First email to: ${firstTime.join(", ")}`);
  if (all.length > 10) add("many_recipients", "confirm", `This goes to ${all.length} people.`);

  // R6 — sensitive data
  const pii = scanPii(`${input.subject}\n${input.body}`);
  for (const hit of pii) add(`pii_${hit.kind}`, "block", `Contains a ${hit.label} (${hit.preview}). Remove it before sending.`);
  const sensitiveItems = pii.map((p) => p.label);
  for (const a of input.attachments) if (a.containsPii) sensitiveItems.push(`Attachment ${a.filename} has sensitive data`);
  if (input.attachments.some((a) => a.containsPii)) {
    add("pii_attachment", "confirm", "An attachment contains sensitive data (ID numbers, card numbers or passwords).");
  }

  // R7 — attachments
  for (const a of input.attachments) {
    if (RISKY_EXTENSIONS.test(a.filename)) add("risky_attachment", "block", `${a.filename} is an executable file type.`);
    if (a.sizeBytes > MAX_ATTACHMENT_BYTES) add("attachment_too_large", "block", `${a.filename} is over 20 MB.`);
  }
  if (/\b(attached|attachment|please find)\b/i.test(input.body) && !input.attachments.length) {
    add("missing_attachment", "confirm", "The email mentions an attachment, but nothing is attached.");
  }

  // R8 — Fact-Lock
  if (input.unverifiedClaims > 0) {
    add("unverified_claims", "block", `${input.unverifiedClaims} statement(s) aren't backed by anything you said. Approve or remove them.`);
  }

  // R9 — prompt injection traces
  if (input.suspiciousInstructions.length) {
    add("prompt_injection_detected", "confirm", `Your file contained ${input.suspiciousInstructions.length} hidden instruction(s) aimed at AI. They were ignored.`);
  }
  if (input.body.split(/\n/).some((l) => looksLikeInjection(l))) {
    add("injection_text_in_body", "block", "The draft contains text that looks like instructions to an AI.");
  }

  // R10 — rate limit
  if (input.sentLast24h >= input.dailyLimit) {
    add("daily_limit", "block", `Daily send limit reached (${input.dailyLimit}).`);
  }

  // R11 — header safety
  if (/[\r\n]/.test(input.subject)) add("header_injection", "block", "Subject contains a line break.");

  const blastRadius: BlastRadius = {
    recipientCount: all.length,
    externalDomains,
    attachmentCount: input.attachments.length,
    sensitiveItems,
    firstTimeRecipients: firstTime,
  };

  return { passed: !findings.some((f) => f.severity === "block"), findings, blastRadius };
}
