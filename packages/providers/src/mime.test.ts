import { describe, expect, it } from "vitest";
import { buildMime, encodeHeader, toBase64Url } from "./mime";

const email = {
  from: { name: "Jhon", email: "Jhon@company.com" },
  to: [{ name: "Justin", email: "justin@company.com" }],
  cc: [],
  subject: "Leave request – 16 Nov",
  bodyText: "Hi Justin,\n\nவணக்கம்! Leave request.\n\nJhon",
  attachments: [],
};

describe("MIME builder", () => {
  it("encodes non-ASCII subjects (RFC 2047) and keeps ASCII readable", () => {
    expect(encodeHeader("Hello")).toBe("Hello");
    expect(encodeHeader("Leave – 16 Nov")).toMatch(/^=\?UTF-8\?B\?/);
  });

  it("builds a valid single-part message with a UTF-8 body", () => {
    const mime = buildMime(email, { date: new Date("2026-11-15T10:00:00Z") });
    expect(mime).toContain('To: "Justin" <justin@company.com>');
    expect(mime).toContain("Content-Type: text/plain; charset=UTF-8");
    const b64 = mime.split("\r\n\r\n")[1]!.replace(/\r\n/g, "");
    expect(Buffer.from(b64, "base64").toString("utf8")).toContain("வணக்கம்");
  });

  it("builds multipart messages with attachments", () => {
    const mime = buildMime(
      { ...email, attachments: [{ filename: "report.pdf", mimeType: "application/pdf", content: Buffer.from("%PDF-1.4") }] },
      { boundary: "B" },
    );
    expect(mime).toContain('multipart/mixed; boundary="B"');
    expect(mime).toContain('filename="report.pdf"');
    expect(mime.trimEnd().endsWith("--B--")).toBe(true);
  });

  it("rejects header injection", () => {
    expect(() => buildMime({ ...email, subject: "Hi\r\nBcc: evil@x.com" })).toThrow(/header injection/);
    expect(() => buildMime({ ...email, to: [{ name: "x", email: "a@b.com\r\nBcc: evil@x.com" }] })).toThrow();
  });

  it("produces URL-safe base64 for the Gmail API", () => {
    expect(toBase64Url("??>>")).not.toMatch(/[+/=]/);
  });
});
