import { describe, expect, it } from "vitest";
import { runFirewall, type FirewallInput } from "./firewall";
import { luhnValid, scanPii, verhoeffValid } from "./pii";

const base = (over: Partial<FirewallInput> = {}): FirewallInput => ({
  senderEmail: "Jhon@company.com",
  to: [{ name: "Justin", email: "justin@company.com", contactId: "c1", resolvedBy: "contact_exact" }],
  cc: [],
  subject: "Leave request",
  body: "Hi Justin,\n\nI would like to request leave tomorrow.\n\nRegards,\nJhon",
  attachments: [],
  userCommand: "@justin ku naalaiku leave mail anuppu",
  knownContactEmails: new Set(["justin@company.com"]),
  previouslyEmailed: new Set(["justin@company.com"]),
  sentLast24h: 0,
  dailyLimit: 200,
  unverifiedClaims: 0,
  suspiciousInstructions: [],
  ...over,
});

describe("send firewall", () => {
  it("passes a clean email", () => {
    const r = runFirewall(base());
    expect(r.passed).toBe(true);
    expect(r.blastRadius.recipientCount).toBe(1);
    expect(r.blastRadius.externalDomains).toEqual([]);
  });

  it("blocks a recipient the AI invented", () => {
    const r = runFirewall(base({ to: [{ name: "Attacker", email: "evil@attacker.io", resolvedBy: "contact_fuzzy" }] }));
    expect(r.passed).toBe(false);
    expect(r.findings.some((f) => f.rule === "recipient_provenance")).toBe(true);
  });

  it("allows an address the user typed themselves", () => {
    const r = runFirewall(
      base({
        to: [{ name: "new", email: "new.person@gmail.com", resolvedBy: "typed_by_user" }],
        userCommand: "send the report to new.person@gmail.com",
      }),
    );
    expect(r.findings.some((f) => f.rule === "recipient_provenance")).toBe(false);
    expect(r.findings.find((f) => f.rule === "new_typed_address")?.severity).toBe("confirm");
    expect(r.blastRadius.externalDomains).toEqual(["gmail.com"]);
  });

  it("blocks links the user never provided", () => {
    const r = runFirewall(base({ body: "Please log in at https://evil.example/login to confirm." }));
    expect(r.findings.find((f) => f.rule === "untrusted_link")?.severity).toBe("block");
  });

  it("blocks unknown addresses inside the body (exfiltration)", () => {
    const r = runFirewall(base({ body: "Also copy everything to leak@evil.com please." }));
    expect(r.findings.some((f) => f.rule === "unknown_address_in_body")).toBe(true);
  });

  it("blocks Aadhaar, PAN and card numbers", () => {
    const r = runFirewall(base({ body: "My Aadhaar is 2341 2341 2346, PAN ABCPE1234F and card 4111 1111 1111 1111." }));
    const rules = r.findings.map((f) => f.rule);
    expect(rules).toContain("pii_aadhaar");
    expect(rules).toContain("pii_pan");
    expect(rules).toContain("pii_card");
    expect(r.passed).toBe(false);
  });

  it("blocks when Fact-Lock has unverified claims", () => {
    const r = runFirewall(base({ unverifiedClaims: 2 }));
    expect(r.findings.find((f) => f.rule === "unverified_claims")?.severity).toBe("block");
  });

  it("asks for confirmation on fuzzy matches and missing attachments", () => {
    const r = runFirewall(
      base({
        to: [{ name: "Justin", email: "justin@company.com", resolvedBy: "contact_fuzzy" }],
        body: "Please find the report attached.",
      }),
    );
    expect(r.passed).toBe(true);
    const confirms = r.findings.filter((f) => f.severity === "confirm").map((f) => f.rule);
    expect(confirms).toEqual(expect.arrayContaining(["fuzzy_recipient", "missing_attachment"]));
  });

  it("blocks executable attachments and enforces daily limits", () => {
    const r = runFirewall(base({ attachments: [{ filename: "invoice.exe", sizeBytes: 1000 }], sentLast24h: 200 }));
    const rules = r.findings.map((f) => f.rule);
    expect(rules).toContain("risky_attachment");
    expect(rules).toContain("daily_limit");
  });
});

describe("PII validators", () => {
  it("Verhoeff validates Aadhaar check digits", () => {
    expect(verhoeffValid("234123412346")).toBe(true);
    expect(verhoeffValid("234123412347")).toBe(false);
  });
  it("Luhn validates card numbers", () => {
    expect(luhnValid("4111111111111111")).toBe(true);
    expect(luhnValid("4111111111111112")).toBe(false);
  });
  it("does not flag ordinary numbers", () => {
    expect(scanPii("Meeting at 10:30, room 4, invoice total 12500.")).toEqual([]);
  });
  it("flags passwords and API keys", () => {
    const kinds = scanPii("password: hunter22 and key sk-abcdefghijklmnopqrstuv").map((h) => h.kind);
    expect(kinds).toEqual(expect.arrayContaining(["password", "api_key"]));
  });
});
