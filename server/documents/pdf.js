import { extname } from "node:path";
import { PDFParse } from "pdf-parse";
import { MAX_DOCUMENT_SIZE } from "../validation.js";

const maxExtractedTextLength = 100_000;
const chunkLength = 1_200;
const chunkOverlap = 200;

export class PdfDocumentError extends Error {}

export function validatePdfUpload(file) {
  if (!file) return "Choose a PDF document to upload.";
  if (extname(file.originalname ?? "").toLowerCase() !== ".pdf") {
    return "Only PDF documents are supported.";
  }
  if (!["application/pdf", "application/x-pdf", "application/octet-stream"].includes(file.mimetype)) {
    return "Only PDF documents are supported.";
  }
  if (file.size > MAX_DOCUMENT_SIZE) {
    return "PDF documents must be 10 MB or smaller.";
  }
  if (!Buffer.isBuffer(file.buffer) || file.buffer.subarray(0, 5).toString() !== "%PDF-") {
    return "The selected file is not a valid PDF document.";
  }
  return null;
}

export async function extractPdfPages(file) {
  const parser = new PDFParse({ data: file.buffer });
  try {
    const result = await parser.getText();
    const pages = result.pages
      .map((page) => ({
        pageNumber: page.num,
        text: page.text.replace(/\u0000/g, "").trim(),
      }))
      .filter((page) => page.text);
    const extractedLength = pages.reduce((length, page) => length + page.text.length, 0);

    if (extractedLength === 0) {
      throw new PdfDocumentError(
        "No readable text was found in the PDF. Scanned or image-only PDFs are not supported.",
      );
    }
    if (extractedLength > maxExtractedTextLength) {
      throw new PdfDocumentError(
        "The PDF contains too much text to index. Use a document with 100,000 characters or fewer.",
      );
    }

    return { pages, pageCount: result.total };
  } catch (error) {
    if (error instanceof PdfDocumentError) throw error;
    throw new PdfDocumentError("Could not read this PDF. Check that it is not damaged or password-protected.");
  } finally {
    await parser.destroy();
  }
}

export function chunkPdfPages(pages) {
  const chunks = [];
  for (const page of pages) {
    for (let start = 0; start < page.text.length;) {
      const end = Math.min(start + chunkLength, page.text.length);
      chunks.push({
        pageNumber: page.pageNumber,
        chunkIndex: chunks.length,
        text: page.text.slice(start, end),
      });
      if (end === page.text.length) break;
      start = end - chunkOverlap;
    }
  }
  return chunks;
}
