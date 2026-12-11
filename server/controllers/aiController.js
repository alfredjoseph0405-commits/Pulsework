import { GoogleGenAI } from "@google/genai";
import { sanitizeAiResponse } from "../ai/sanitize-response.js";
import {
  isPlaceholderGeminiKey,
  validatePrompt,
} from "../validation.js";
import { logRequestError } from "../logging.js";

export async function generateResponse(request, response) {
  const promptError = validatePrompt(request.body?.prompt);
  if (promptError) {
    return response.status(400).json({ error: promptError });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (isPlaceholderGeminiKey(apiKey)) {
    return response.status(503).json({
      error: "Gemini is not configured. Set GEMINI_API_KEY on the server.",
    });
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const result = await ai.models.generateContent({
      model: process.env.GEMINI_MODEL?.trim() || "gemini-3.6-flash",
      contents: request.body.prompt.trim(),
    });
    const text = sanitizeAiResponse(result.text);
    if (!text) {
      return response.status(502).json({
        error: "Gemini did not return a text response.",
      });
    }
    return response.json({ response: text });
  } catch (error) {
    logRequestError(request, error);
    return response.status(502).json({
      error: "Gemini request failed. Check the server configuration and try again.",
    });
  }
}
