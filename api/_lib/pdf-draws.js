// Test helper.
import { PDFDocument, PDFRawStream, decodePDFRawStream } from "pdf-lib";

/** Does the PDF draw this text (standard fonts are written as hex)? */
export async function draws(bytes, text) {
  const doc = await PDFDocument.load(bytes);
  const hex = Buffer.from(text, "latin1").toString("hex");
  return doc.context.enumerateIndirectObjects().some(([, o]) => {
    if (!(o instanceof PDFRawStream) || /\/(Image|ObjStm|XRef)\b/.test(String(o.dict))) return false;
    try { return Buffer.from(decodePDFRawStream(o).decode()).toString("latin1").toLowerCase().includes(hex); } catch { return false; }
  });
}
