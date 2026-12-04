import test from "node:test";
import assert from "node:assert/strict";
import {
  isPlaceholderGeminiKey,
  validatePrompt,
  validateUpload,
} from "../validation.js";
import { app } from "../index.js";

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

test("AI route reports missing configuration and applies a per-IP limit", async () => {
  const previousKey = process.env.GEMINI_API_KEY;
  process.env.GEMINI_API_KEY = "your_gemini_api_key";
  const server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const address = server.address();

  try {
    const url = `http://127.0.0.1:${address.port}/api/ai/generate`;
    const first = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Summarize this task" }),
    });
    assert.equal(first.status, 503);
    assert.match((await first.json()).error, /GEMINI_API_KEY/);

    for (let index = 0; index < 9; index += 1) {
      await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: "Summarize this task" }),
      });
    }
    const limited = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: "Summarize this task" }),
    });
    assert.equal(limited.status, 429);
  } finally {
    await new Promise((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    if (previousKey === undefined) delete process.env.GEMINI_API_KEY;
    else process.env.GEMINI_API_KEY = previousKey;
  }
});
