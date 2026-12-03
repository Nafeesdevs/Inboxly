import { createUpload, MAX_UPLOAD_BYTES, UserFacingError } from "@inboxly/core";
import { authed } from "@/lib/api";

export const POST = authed(async (req, { user }) => {
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) throw new UserFacingError("Attach a file");
  if (file.size > MAX_UPLOAD_BYTES) throw new UserFacingError("File is larger than 15 MB");

  try {
    const up = await createUpload(user.id, {
      filename: file.name,
      mimeType: file.type || "application/octet-stream",
      data: Buffer.from(await file.arrayBuffer()),
    });
    return {
      id: up.id,
      filename: up.filename,
      sizeBytes: up.sizeBytes,
      documentType: up.readerOutput?.documentType ?? null,
      summary: up.readerOutput?.summary ?? null,
      suspiciousInstructions: up.readerOutput?.suspiciousInstructions.length ?? 0,
      containsPii: up.readerOutput?.containsPii ?? false,
      extractionEmpty: up.readerOutput?.extractionEmpty ?? false,
      lineCount: up.readerOutput?.lines.filter((l) => l.trim()).length ?? 0,
    };
  } catch (err) {
    if (err instanceof Error && /Unsupported|larger/.test(err.message)) throw new UserFacingError(err.message);
    throw err;
  }
});
