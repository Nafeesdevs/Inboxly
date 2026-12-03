/**
 * Text extraction for uploads: PDF, DOCX, XLSX/CSV, plain text.
 * Scanned PDFs (no text layer) return empty text; the UI tells the user.
 */

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

export const ALLOWED_TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "text/plain": "txt",
  "text/markdown": "md",
};

export function detectKind(filename: string, mimeType: string): string | null {
  if (ALLOWED_TYPES[mimeType]) return ALLOWED_TYPES[mimeType]!;
  const ext = filename.split(".").pop()?.toLowerCase() ?? "";
  return ["pdf", "docx", "xlsx", "csv", "txt", "md"].includes(ext) ? ext : null;
}

export async function extractText(buffer: Buffer, filename: string, mimeType: string): Promise<string> {
  const kind = detectKind(filename, mimeType);
  switch (kind) {
    case "pdf": {
      const { extractText: pdfText, getDocumentProxy } = await import("unpdf");
      const pdf = await getDocumentProxy(new Uint8Array(buffer));
      const { text } = await pdfText(pdf, { mergePages: false });
      return (Array.isArray(text) ? text.join("\n") : text).replace(/\u0000/g, "");
    }
    case "docx": {
      const mammoth = await import("mammoth");
      const { value } = await mammoth.extractRawText({ buffer });
      return value;
    }
    case "xlsx": {
      const ExcelJS = (await import("exceljs")).default;
      const wb = new ExcelJS.Workbook();
      await wb.xlsx.load(buffer as unknown as ArrayBuffer);
      const out: string[] = [];
      wb.eachSheet((sheet) => {
        out.push(`# ${sheet.name}`);
        sheet.eachRow((row) => {
          const values = (row.values as unknown[]).slice(1).map((v) => {
            if (v === null || v === undefined) return "";
            if (typeof v === "object" && v !== null && "text" in v) return String((v as { text: unknown }).text);
            if (typeof v === "object" && v !== null && "result" in v) return String((v as { result: unknown }).result);
            if (v instanceof Date) return v.toISOString().slice(0, 10);
            return String(v);
          });
          out.push(values.join("\t"));
        });
      });
      return out.join("\n");
    }
    case "csv":
    case "txt":
    case "md":
      return buffer.toString("utf8");
    default:
      throw new Error(`Unsupported file type: ${filename}`);
  }
}
