import { z } from "zod";

export const ContactInput = z.object({
  name: z.string().min(1).max(120),
  email: z.email(),
  aliases: z.array(z.string().max(60)).max(10).default([]),
  relationship: z.enum(["manager", "colleague", "friend", "client", "family", "other"]).nullable().default(null),
  toneProfile: z
    .object({
      formality: z.enum(["casual", "neutral", "formal"]),
      greeting: z.string().max(40).optional(),
      signoff: z.string().max(40).optional(),
    })
    .nullable()
    .default(null),
});

export const TemplateInput = z.object({
  name: z.string().min(1).max(80),
  command: z.string().min(1).max(2000),
  scheduleKind: z.enum(["none", "daily", "weekdays", "weekly"]).default("none"),
  scheduleTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .nullable()
    .default(null),
  scheduleWeekday: z.number().int().min(0).max(6).nullable().default(null),
  enabled: z.boolean().default(true),
});
