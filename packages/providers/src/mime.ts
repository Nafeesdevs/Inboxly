import { randomBytes } from "node:crypto";
import type { OutgoingEmail } from "./types";

/**
 * Builds an RFC 5322 message with RFC 2047 encoded headers (non-ASCII subjects/names
 * like Tamil or Hindi stay intact) and base64 bodies. Gmail's API takes this raw
 * message base64url-encoded.
 */

export function encodeHeader(value: string): string {
  // Only encode when needed; ASCII stays readable.
  return /^[\x20-\x7E]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

export function formatAddress(a: { name: string | null; email: string }): string {
  if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(a.email)) throw new Error(`Invalid email address: ${a.email}`);
  if (!a.name) return a.email;
  const name = /^[\w .'-]*$/.test(a.name) ? `"${a.name.replace(/"/g, "")}"` : encodeHeader(a.name);
  return `${name} <${a.email}>`;
}

function chunk76(b64: string): string {
  return b64.replace(/.{1,76}/g, "$&\r\n").trimEnd();
}

/** Header injection guard: CR/LF in any header value is rejected outright. */
function assertNoNewlines(...values: string[]) {
  for (const v of values) if (/[\r\n]/.test(v)) throw new Error("Header value contains a newline (header injection attempt)");
}

export function buildMime(email: OutgoingEmail, opts: { boundary?: string; date?: Date } = {}): string {
  assertNoNewlines(email.subject, email.from.email, ...(email.from.name ? [email.from.name] : []));
  for (const r of [...email.to, ...email.cc]) assertNoNewlines(r.name, r.email);

  const boundary = opts.boundary ?? `inboxly_${randomBytes(12).toString("hex")}`;
  const headers = [
    `From: ${formatAddress(email.from)}`,
    `To: ${email.to.map(formatAddress).join(", ")}`,
    ...(email.cc.length ? [`Cc: ${email.cc.map(formatAddress).join(", ")}`] : []),
    `Subject: ${encodeHeader(email.subject)}`,
    `Date: ${(opts.date ?? new Date()).toUTCString()}`,
    "MIME-Version: 1.0",
    "X-Mailer: Inboxly AI",
    ...(email.inReplyToMessageId ? [`In-Reply-To: ${email.inReplyToMessageId}`, `References: ${email.inReplyToMessageId}`] : []),
  ];

  const textPart = [
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
    "",
    chunk76(Buffer.from(email.bodyText, "utf8").toString("base64")),
  ].join("\r\n");

  if (!email.attachments.length) {
    return [...headers, textPart].join("\r\n");
  }

  const parts = [
    `--${boundary}\r\n${textPart}`,
    ...email.attachments.map((a) => {
      assertNoNewlines(a.filename, a.mimeType);
      return [
        `--${boundary}`,
        `Content-Type: ${a.mimeType}; name="${encodeHeader(a.filename)}"`,
        `Content-Disposition: attachment; filename="${encodeHeader(a.filename)}"`,
        "Content-Transfer-Encoding: base64",
        "",
        chunk76(a.content.toString("base64")),
      ].join("\r\n");
    }),
    `--${boundary}--`,
  ];

  return [...headers, `Content-Type: multipart/mixed; boundary="${boundary}"`, "", ...parts].join("\r\n");
}

export function toBase64Url(input: string): string {
  return Buffer.from(input, "utf8").toString("base64url");
}
