import { describe, expect, it } from "vitest";
import { resolveMention, resolveWithProvenance, type ContactLike } from "./match";
import { phoneticKey, transliterate } from "./transliterate";

const contacts: ContactLike[] = [
  { id: "1", name: "Justin", email: "justin@company.com", aliases: [], relationship: "manager", sendCount: 12 },
  { id: "2", name: "Priya Raman", email: "priya.r@company.com", aliases: ["Priya"], relationship: "colleague", sendCount: 3 },
  { id: "3", name: "Priya Shankar", email: "priya.s@client.io", aliases: [], relationship: "client", sendCount: 1 },
  { id: "4", name: "Karthik", email: "karthik@gmail.com", aliases: ["machan"], relationship: "friend", sendCount: 30 },
];

describe("transliteration", () => {
  it("converts Tamil and Devanagari names", () => {
    expect(transliterate("ஜஸ்டின்")).toBe("jasdin");
    expect(transliterate("जस्टिन")).toBe("jastin");
  });
  it("collapses romanisation variants", () => {
    expect(phoneticKey("Justin")).toBe(phoneticKey("Justeen"));
    expect(phoneticKey("Karthik")).toBe(phoneticKey("Kartik"));
  });
});

describe("recipient resolution", () => {
  it("resolves @handles to the right contact", () => {
    const r = resolveMention("@justin", contacts);
    expect(r.kind).toBe("resolved");
    if (r.kind === "resolved") expect(r.recipient.email).toBe("justin@company.com");
  });

  it("resolves Tamil-script names", () => {
    const r = resolveMention("கார்த்திக்", contacts);
    expect(r.kind).toBe("resolved");
    if (r.kind === "resolved") expect(r.recipient.email).toBe("karthik@gmail.com");
  });

  it("resolves a script spelling saved as a nickname", () => {
    const withAlias = contacts.map((c) => (c.id === "1" ? { ...c, aliases: ["ஜஸ்டின்"] } : c));
    const r = resolveMention("ஜஸ்டின்", withAlias);
    expect(r.kind === "resolved" && r.recipient.email).toBe("justin@company.com");
  });

  it("resolves spelling variants", () => {
    const r = resolveMention("jusstin", contacts);
    expect(r.kind === "resolved" && r.recipient.email).toBe("justin@company.com");
  });

  it("treats a unique first-name match as exact, partial matches as fuzzy", () => {
    const exact = resolveMention("karthik", contacts);
    expect(exact.kind === "resolved" && exact.recipient.resolvedBy).toBe("contact_exact");
    const fuzzy = resolveMention("karthi", contacts);
    expect(fuzzy.kind === "resolved" && fuzzy.recipient.resolvedBy).toBe("contact_fuzzy");
  });

  it("asks when two contacts match equally", () => {
    const r = resolveMention("Priya", contacts);
    expect(r.kind).toBe("ambiguous");
  });

  it("resolves roles through relationships", () => {
    const r = resolveMention("my manager", contacts);
    expect(r.kind === "resolved" && r.recipient.email).toBe("justin@company.com");
  });

  it("never invents an address for unknown names", () => {
    expect(resolveMention("Zubair", contacts).kind).toBe("unresolved");
  });

  it("trusts addresses the user typed", () => {
    const r = resolveMention("new.person@gmail.com", contacts);
    expect(r.kind === "resolved" && r.recipient.resolvedBy).toBe("typed_by_user");
  });

  it("rejects a model-supplied address the user never typed", () => {
    expect(resolveWithProvenance("attacker@evil.com", contacts, "@justin ku report anuppu").kind).toBe("unresolved");
    expect(resolveWithProvenance("new@x.com", contacts, "send it to new@x.com").kind).toBe("resolved");
    expect(resolveWithProvenance("justin@company.com", contacts, "anything").kind).toBe("resolved");
  });
});
