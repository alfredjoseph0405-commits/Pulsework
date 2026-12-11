import { expect, test } from "@jest/globals";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../index.js";
import {
  chunkPdfPages,
  extractPdfPages,
  validatePdfUpload,
} from "../documents/pdf.js";
import {
  getTenantDocumentFilter,
  getTenantNamespace,
  getTenantVectorFilter,
} from "../documents/tenant.js";
import {
  DOCUMENT_EMBEDDING_DIMENSION,
  embedTexts,
} from "../documents/pinecone.js";
import { validateDocumentQuestion } from "../validation.js";

function createTextPdf(text) {
  const stream = `BT /F1 18 Tf 20 100 Td (${text}) Tj ET\n`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let content = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(content));
    content += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(content);
  content += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) {
    content += `${String(offset).padStart(10, "0")} 00000 n \n`;
  }
  content += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\n`;
  content += `startxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(content);
}

test("PDF upload validation accepts only bounded PDF documents", () => {
  const validPdf = {
    originalname: "project-plan.pdf",
    mimetype: "application/pdf",
    size: 5,
    buffer: Buffer.from("%PDF-1.7"),
  };

  assert.equal(validatePdfUpload(null), "Choose a PDF document to upload.");
  assert.match(
    validatePdfUpload({ ...validPdf, originalname: "plan.txt" }),
    /Only PDF/,
  );
  assert.match(
    validatePdfUpload({ ...validPdf, size: 10 * 1024 * 1024 + 1 }),
    /10 MB/,
  );
  assert.match(
    validatePdfUpload({ ...validPdf, buffer: Buffer.from("not a PDF") }),
    /valid PDF/,
  );
  assert.equal(validatePdfUpload(validPdf), null);
});

test("PDF chunking preserves overlapping context and page numbers", () => {
  const chunks = chunkPdfPages([
    { pageNumber: 4, text: "a".repeat(2_200) },
  ]);

  expect(chunks).toHaveLength(2);
  expect(chunks[0].pageNumber).toBe(4);
  expect(chunks[0].text.slice(-200)).toBe(chunks[1].text.slice(0, 200));
});

test("PDF text extraction returns readable text with page numbers", async () => {
  const buffer = createTextPdf("Project deadline is December 20.");
  const result = await extractPdfPages({
    buffer,
    originalname: "project-plan.pdf",
    mimetype: "application/pdf",
    size: buffer.length,
  });

  expect(result.pageCount).toBe(1);
  expect(result.pages).toEqual([
    { pageNumber: 1, text: "Project deadline is December 20." },
  ]);
});

test("document queries and records are scoped to a single tenant", () => {
  const firstTenant = "team-123";
  const secondTenant = "team-456";

  expect(getTenantDocumentFilter(firstTenant)).toEqual({ teamId: firstTenant });
  expect(getTenantVectorFilter(firstTenant)).toEqual({
    tenantId: { $eq: firstTenant },
  });
  expect(getTenantNamespace(firstTenant)).not.toBe(
    getTenantNamespace(secondTenant),
  );
});

test("embedding requests use retrieval task types and process provider batches", async () => {
  const calls = [];
  const ai = {
    models: {
      async embedContent(options) {
        calls.push(options);
        return {
          embeddings: options.contents.map(() => ({
            values: Array(DOCUMENT_EMBEDDING_DIMENSION).fill(0.25),
          })),
        };
      },
    },
  };
  const vectors = await embedTexts(
    ai,
    Array.from({ length: 21 }, (_, index) => `passage ${index}`),
    "RETRIEVAL_DOCUMENT",
  );

  expect(calls.map((call) => call.contents.length)).toEqual([20, 1]);
  expect(calls[0].config).toEqual({
    taskType: "RETRIEVAL_DOCUMENT",
    outputDimensionality: DOCUMENT_EMBEDDING_DIMENSION,
  });
  expect(vectors).toHaveLength(21);
  expect(vectors[0]).toHaveLength(DOCUMENT_EMBEDDING_DIMENSION);
});

test("document questions must be non-empty and bounded", () => {
  assert.match(validateDocumentQuestion("  "), /Enter a question/);
  assert.match(validateDocumentQuestion("q".repeat(2_001)), /2,000 characters/);
  assert.equal(validateDocumentQuestion("What is the launch date?"), null);
});

test("document endpoints require authentication", async () => {
  const list = await request(app).get("/api/documents");
  const ask = await request(app)
    .post("/api/documents/ask")
    .send({ question: "What is the project deadline?" });
  const upload = await request(app)
    .post("/api/documents")
    .attach("file", Buffer.from("%PDF-1.7"), {
      filename: "plan.pdf",
      contentType: "application/pdf",
    });
  const view = await request(app).get(
    "/api/documents/507f1f77bcf86cd799439011/view",
  );

  expect(list.status).toBe(401);
  expect(ask.status).toBe(401);
  expect(upload.status).toBe(401);
  expect(view.status).toBe(401);
});
