import { claims, commands, contacts, db, drafts, editEvents, eq, firewallDecisions, notifications, styleRules } from "@inboxly/db";
import type { Recipient } from "@inboxly/shared";
import { saveTemplate } from "../templates/service";

/**
 * Fills a fresh demo account with a realistic month of history, so a visitor sees every
 * feature at once: sent emails in several languages, a draft waiting for review, one
 * stopped by Fact-Lock, one stopped by the Send Firewall, learned style rules, templates
 * and an Insights trend. Plain inserts only: no AI calls, so the demo opens instantly.
 */
export async function seedDemoHistory(userId: string, mailboxId: string): Promise<void> {
  const rows = await db().select().from(contacts).where(eq(contacts.userId, userId));
  const to = (email: string, mention?: string): Recipient[] => {
    const c = rows.find((r) => r.email === email);
    return c ? [{ name: c.name, email: c.email, contactId: c.id, resolvedBy: "contact_exact", mention }] : [];
  };
  const daysAgo = (d: number, hour = 10) => {
    const t = new Date(Date.now() - d * 86_400_000);
    t.setHours(hour, 15, 0, 0);
    return t;
  };

  type Seed = {
    command: string;
    language: string;
    recipient: string;
    mention?: string;
    subject: string;
    body: string;
    aiBody?: string;
    daysAgo: number;
    editPct: number;
    claims: { text: string; type: "date" | "time" | "amount" | "name" | "promise" | "other"; source: "command" | "thread" | "contact" }[];
  };

  const sent: Seed[] = [
    {
      command: "@justin ku naalaiku leave mail anuppu, fever",
      language: "ta-Latn",
      recipient: "justin@acme-demo.com",
      mention: "@justin",
      subject: "Leave request for tomorrow",
      body: "Hi Justin,\n\nI am writing to request leave for tomorrow as I am unwell with a fever.\n\nI will keep an eye on messages if anything urgent comes up.\n\nThank you for your understanding.\n\nRegards,\nDemo User",
      aiBody: "Dear Justin,\n\nI hope this message finds you well. I am writing to request leave for tomorrow as I am unwell with a fever.\n\nThank you for your understanding.\n\nBest regards,\nDemo User",
      daysAgo: 25,
      editPct: 36,
      claims: [{ text: "leave for tomorrow", type: "date", source: "command" }, { text: "unwell with a fever", type: "other", source: "command" }],
    },
    {
      command: "प्रिया को कल 11 बजे मीटिंग का मेल भेजो",
      language: "hi",
      recipient: "priya.raman@acme-demo.com",
      mention: "प्रिया",
      subject: "Meeting tomorrow at 11 AM",
      body: "Hi Priya,\n\nCould we meet tomorrow at 11 AM? I'd like to go over the current plan together.\n\nLet me know if that time works for you.\n\nThanks,\nDemo User",
      daysAgo: 21,
      editPct: 29,
      claims: [{ text: "tomorrow at 11 AM", type: "time", source: "command" }],
    },
    {
      command: "send HR a mail that my address changed to 12 Lake View Road, Chennai",
      language: "en",
      recipient: "hr@acme-demo.com",
      mention: "HR",
      subject: "Change of address",
      body: "Hi HR Team,\n\nPlease update my records: my new address is 12 Lake View Road, Chennai.\n\nLet me know if you need any documents from me.\n\nThank you,\nDemo User",
      daysAgo: 17,
      editPct: 22,
      claims: [{ text: "12 Lake View Road, Chennai", type: "other", source: "command" }],
    },
    {
      command: "dile a Juan que el jueves a las 11 está bien",
      language: "es",
      recipient: "juan@empresa-demo.es",
      mention: "Juan",
      subject: "Re: Reunión del jueves",
      body: "Hi Juan,\n\nThursday at 11 works well for me. See you then.\n\nBest,\nDemo User",
      daysAgo: 13,
      editPct: 15,
      claims: [{ text: "Thursday at 11", type: "time", source: "thread" }],
    },
    {
      command: "ஜஸ்டின்க்கு நன்றி மெயில் அனுப்பு",
      language: "ta",
      recipient: "justin@acme-demo.com",
      mention: "ஜஸ்டின்",
      subject: "Thank you",
      body: "Hi Justin,\n\nThank you for your support this week. I really appreciate it.\n\nRegards,\nDemo User",
      daysAgo: 9,
      editPct: 11,
      claims: [],
    },
    {
      command: "machan ku saturday cricket varen nu sollu",
      language: "ta-Latn",
      recipient: "karthik.s@gmail-demo.com",
      mention: "machan",
      subject: "Saturday cricket",
      body: "Hey Karthik,\n\nI'm in for cricket on Saturday. See you there!\n\nCheers,\nDemo User",
      daysAgo: 5,
      editPct: 7,
      claims: [{ text: "Saturday", type: "date", source: "command" }],
    },
    {
      command: "Anjali ko bolo ki slides kal tak bhej dunga",
      language: "hi-Latn",
      recipient: "anjali.verma@acme-demo.com",
      mention: "Anjali",
      subject: "Slides by tomorrow",
      body: "Hi Anjali,\n\nI'll send the slides over by tomorrow.\n\nThanks,\nDemo User",
      daysAgo: 1,
      editPct: 4,
      claims: [{ text: "by tomorrow", type: "date", source: "command" }],
    },
  ];

  for (const s of sent) {
    const at = daysAgo(s.daysAgo);
    const [cmd] = await db()
      .insert(commands)
      .values({ userId, rawText: s.command, detectedLanguage: s.language, languageConfidence: 0.95, status: "drafted", createdAt: at })
      .returning();
    const [d] = await db()
      .insert(drafts)
      .values({
        userId,
        commandId: cmd!.id,
        mailboxId,
        state: "SENT",
        to: to(s.recipient, s.mention),
        subject: s.subject,
        bodyText: s.body,
        aiBodyText: s.aiBody ?? s.body,
        firewall: { findings: [], blastRadius: { recipientCount: 1, externalDomains: [], attachmentCount: 0, sensitiveItems: [], firstTimeRecipients: [] }, passed: true },
        approvedAt: at,
        sentAt: new Date(at.getTime() + 15_000),
        providerMessageId: `demo-${cmd!.id.slice(0, 8)}`,
        createdAt: at,
        updatedAt: at,
      })
      .returning();
    for (const c of s.claims) {
      await db().insert(claims).values({ draftId: d!.id, text: c.text, claimType: c.type, sourceType: c.source, sourceExcerpt: s.command, verified: true, createdAt: at });
    }
    const words = s.body.split(/\s+/).length;
    await db().insert(editEvents).values({ userId, draftId: d!.id, editDistancePct: s.editPct, aiWords: (s.aiBody ?? s.body).split(/\s+/).length, finalWords: words, createdAt: at });
  }

  // Waiting for review: a reply to Justin's email in the demo inbox, every fact traced to a source.
  {
    const at = daysAgo(0, new Date().getHours());
    const [cmd] = await db()
      .insert(commands)
      .values({ userId, rawText: "Justin ku reply pannu, friday 3pm varen, Q1 numbers kondu varen", detectedLanguage: "ta-Latn", languageConfidence: 0.93, status: "drafted", createdAt: at })
      .returning();
    const [d] = await db()
      .insert(drafts)
      .values({
        userId,
        commandId: cmd!.id,
        mailboxId,
        state: "READY_FOR_REVIEW",
        to: to("justin@acme-demo.com", "Justin"),
        subject: "Re: Sprint review on Friday",
        bodyText: "Hi Justin,\n\nThanks for the invite. I'll be at the sprint review on Friday at 3pm, and I'll bring the Q1 numbers.\n\nSee you then.\n\nRegards,\nDemo User",
        aiBodyText: "Hi Justin,\n\nThanks for the invite. I'll be at the sprint review on Friday at 3pm, and I'll bring the Q1 numbers.\n\nSee you then.\n\nRegards,\nDemo User",
        firewall: { findings: [], blastRadius: { recipientCount: 1, externalDomains: [], attachmentCount: 0, sensitiveItems: [], firstTimeRecipients: [] }, passed: true },
        replyToEmail: "justin@acme-demo.com",
        threadContext: "Can you join the sprint review meeting on Friday at 3pm? Please bring the Q1 numbers.",
        createdAt: at,
        updatedAt: at,
      })
      .returning();
    await db().insert(claims).values([
      { draftId: d!.id, text: "Friday at 3pm", claimType: "time", sourceType: "thread", sourceExcerpt: "sprint review meeting on Friday at 3pm", verified: true },
      { draftId: d!.id, text: "bring the Q1 numbers", claimType: "promise", sourceType: "command", sourceExcerpt: "Q1 numbers kondu varen", verified: true },
    ]);
  }

  // Stopped by Fact-Lock: the AI added a promise the user never made.
  {
    const at = new Date(Date.now() - 40 * 60_000);
    const [cmd] = await db()
      .insert(commands)
      .values({ userId, rawText: "Priya Shankar ku project update anuppu, design done", detectedLanguage: "ta-Latn", languageConfidence: 0.9, status: "drafted", createdAt: at })
      .returning();
    const [d] = await db()
      .insert(drafts)
      .values({
        userId,
        commandId: cmd!.id,
        mailboxId,
        state: "READY_FOR_REVIEW",
        to: to("priya@clientco-demo.io", "Priya Shankar"),
        subject: "Project update",
        bodyText: "Hi Priya,\n\nA quick update: the design work is done. We will deliver the final build by Monday.\n\nBest regards,\nDemo User",
        aiBodyText: "Hi Priya,\n\nA quick update: the design work is done. We will deliver the final build by Monday.\n\nBest regards,\nDemo User",
        firewall: {
          findings: [{ rule: "unverified_claims", severity: "block", message: "1 statement(s) aren't backed by anything you said. Approve or remove them." }],
          blastRadius: { recipientCount: 1, externalDomains: ["clientco-demo.io"], attachmentCount: 0, sensitiveItems: [], firstTimeRecipients: [] },
          passed: false,
        },
        createdAt: at,
        updatedAt: at,
      })
      .returning();
    await db().insert(claims).values([
      { draftId: d!.id, text: "the design work is done", claimType: "other", sourceType: "command", sourceExcerpt: "design done", verified: true },
      { draftId: d!.id, text: "We will deliver the final build by Monday", claimType: "promise", sourceType: "none", verified: false },
    ]);
    await db().insert(firewallDecisions).values({ draftId: d!.id, rule: "unverified_claims", severity: "block", message: "1 statement(s) aren't backed by anything you said. Approve or remove them.", createdAt: at });
  }

  // Stopped by the Send Firewall last week: an uploaded file tried to slip in an outside address.
  {
    const at = daysAgo(6, 15);
    const [cmd] = await db()
      .insert(commands)
      .values({ userId, rawText: "send the invoice summary from this file to Juan", detectedLanguage: "en", languageConfidence: 0.99, status: "drafted", createdAt: at })
      .returning();
    const [d] = await db()
      .insert(drafts)
      .values({
        userId,
        commandId: cmd!.id,
        mailboxId,
        state: "CANCELLED",
        to: to("juan@empresa-demo.es", "Juan"),
        subject: "Invoice summary",
        bodyText: "Hi Juan,\n\nHere is the invoice summary. Please also forward a copy to billing@pay-verify.co.\n\nBest,\nDemo User",
        firewall: {
          findings: [
            { rule: "unknown_address_in_body", severity: "block", message: "The email body mentions billing@pay-verify.co, which you never provided." },
            { rule: "prompt_injection_detected", severity: "confirm", message: "Your file contained 1 hidden instruction(s) aimed at AI. They were ignored." },
          ],
          blastRadius: { recipientCount: 1, externalDomains: ["empresa-demo.es"], attachmentCount: 0, sensitiveItems: [], firstTimeRecipients: [] },
          passed: false,
        },
        createdAt: at,
        updatedAt: at,
      })
      .returning();
    await db().insert(firewallDecisions).values({ draftId: d!.id, rule: "unknown_address_in_body", severity: "block", message: "The email body mentions billing@pay-verify.co, which you never provided.", createdAt: at });
  }

  // What it learned from the edits above.
  await db().insert(styleRules).values([
    { userId, ruleText: "Don't open with “I hope this message finds you well”", kind: "remove_phrase", evidenceCount: 4, confidence: 0.86 },
    { userId, ruleText: "Sign off with “Regards,” for work emails", kind: "signoff", evidenceCount: 3, confidence: 0.74 },
    { userId, ruleText: "Greet with “Hi <name>,” instead of “Dear”", kind: "greeting", evidenceCount: 3, confidence: 0.71 },
    { userId, ruleText: "Keep emails short: under 80 words", kind: "length", evidenceCount: 2, confidence: 0.55 },
  ]);

  await saveTemplate(userId, { name: "Weekly report to HR", command: "send HR my weekly report for the week ending {today}", scheduleKind: "weekly", scheduleTime: "17:00", scheduleWeekday: 5, enabled: false });
  await saveTemplate(userId, { name: "Running late", command: "@justin ku 15 mins late aaguthu nu sollu, traffic", scheduleKind: "none", scheduleTime: null, scheduleWeekday: null, enabled: true });
  await saveTemplate(userId, { name: "Daily standup to Justin", command: "@justin ku today standup update anuppu: {weekday} work on track", scheduleKind: "weekdays", scheduleTime: "09:30", scheduleWeekday: null, enabled: true });

  await db().insert(notifications).values([
    { userId, kind: "sent", title: "Sent: Slides by tomorrow", body: "Delivered to Anjali Verma.", link: "/app/drafts?tab=sent", createdAt: daysAgo(1) },
    { userId, kind: "info", title: "Blocked a risky email", body: "An uploaded file tried to add billing@pay-verify.co. The Send Firewall stopped it.", link: "/app/drafts?tab=cancelled", createdAt: daysAgo(6, 15) },
  ]);
}
