import { randomUUID } from "node:crypto";
import { and, db, eq, gt, inArray, uploads, type Upload } from "@inboxly/db";
import { getLlm } from "@inboxly/llm";
import { env } from "@inboxly/shared";
import { scanPii } from "../firewall/pii";
import { detectKind, extractText, MAX_UPLOAD_BYTES } from "./extract";
import { getStorage } from "./storage";

const MAX_READER_CHARS = 60_000;

/**
 * Upload flow: validate → store → extract text → QUARANTINED Reader → save structured output.
 * Raw text never reaches the Planner; only the Reader's summary/facts do.
 */
export async function createUpload(userId: string, file: { filename: string; mimeType: string; data: Buffer }): Promise<Upload> {
  if (file.data.length > MAX_UPLOAD_BYTES) throw new Error("File is larger than 15 MB");
  const kind = detectKind(file.filename, file.mimeType);
  if (!kind) throw new Error("Unsupported file type. Use PDF, DOCX, XLSX, CSV or TXT.");

  const safeName = file.filename.replace(/[^\p{L}\p{N}._ -]/gu, "_").slice(0, 120);
  const key = `${userId}/${randomUUID()}/${safeName}`;
  await getStorage().put(key, file.data, file.mimeType);

  const text = await extractText(file.data, file.filename, file.mimeType).catch(() => "");
  const lines = text.split(/\r?\n/).slice(0, 500);
  const reader = text.trim()
    ? await getLlm().readDocument({ filename: safeName, text: text.slice(0, MAX_READER_CHARS) })
    : { documentType: kind, summary: "No readable text found (it may be a scanned document).", keyFacts: [], suspiciousInstructions: [] };

  const [row] = await db()
    .insert(uploads)
    .values({
      userId,
      storageKey: key,
      filename: safeName,
      mimeType: file.mimeType,
      sizeBytes: file.data.length,
      readerOutput: { ...reader, lines, containsPii: scanPii(text).length > 0, extractionEmpty: !text.trim() },
      expiresAt: new Date(Date.now() + env().UPLOAD_TTL_HOURS * 3600 * 1000),
    })
    .returning();
  return row!;
}

export async function getUserUploads(userId: string, ids: string[]): Promise<Upload[]> {
  if (!ids.length) return [];
  return db()
    .select()
    .from(uploads)
    .where(and(eq(uploads.userId, userId), inArray(uploads.id, ids), gt(uploads.expiresAt, new Date())));
}
