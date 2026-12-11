import { expect, test } from "@jest/globals";
import assert from "node:assert/strict";
import request from "supertest";
import {
  isPlaceholderGeminiKey,
  validatePrompt,
  validateUpload,
} from "../validation.js";
import { app } from "../index.js";
import { sanitizeAiResponse } from "../ai/sanitize-response.js";

test("prompt validation rejects empty and oversized prompts", () => {
  assert.equal(validatePrompt(""), "Prompt must be a non-empty string.");
  assert.equal(validatePrompt("   "), "Prompt must be a non-empty string.");
  assert.match(validatePrompt("x".repeat(10_001)), /10,000 characters/);
  assert.equal(validatePrompt("Explain this task"), null);
});

test("Gemini configuration rejects missing and placeholder keys", () => {
  assert.equal(isPlaceholderGeminiKey(undefined), true);
  assert.equal(isPlaceholderGeminiKey("your_gemini_api_key"), true);
  assert.equal(isPlaceholderGeminiKey("AIza-real-looking-key"), false);
});

test("upload validation accepts only JPG/PNG under 10 MB", () => {
  assert.match(validateUpload(null), /No file/);
  assert.match(
    validateUpload({ mimetype: "image/gif", size: 100 }),
    /Only JPG and PNG/,
  );
  assert.match(
    validateUpload({ mimetype: "image/png", size: 10 * 1024 * 1024 + 1 }),
    /10 MB/,
  );
  assert.equal(validateUpload({ mimetype: "image/jpeg", size: 100 }), null);
  assert.equal(validateUpload({ mimetype: "image/png", size: 100 }), null);
});

test("AI response sanitization strips HTML and control characters", () => {
  assert.equal(
    sanitizeAiResponse("<script>alert(1)</script>Hello <b>team</b>\u0000"),
    "Hello team",
  );
  assert.equal(sanitizeAiResponse(null), "");
});

test("workspace APIs require authentication and AI requests are rate limited", async () => {
  const unauthenticatedTasks = await request(app).get("/api/tasks");
  expect(unauthenticatedTasks.status).toBe(401);

  const first = await request(app)
    .post("/api/ai/generate")
    .send({ prompt: "Summarize this task" });
  expect(first.status).toBe(401);

  for (let index = 0; index < 9; index += 1) {
    await request(app)
      .post("/api/ai/generate")
      .send({ prompt: "Summarize this task" });
  }
  const limited = await request(app)
    .post("/api/ai/generate")
    .send({ prompt: "Summarize this task" });
  expect(limited.status).toBe(429);
});
