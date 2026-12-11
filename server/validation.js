export const MAX_PROMPT_LENGTH = 10_000;
export const MAX_UPLOAD_SIZE = 10 * 1024 * 1024;
export const MAX_DOCUMENT_SIZE = 10 * 1024 * 1024;
export const MAX_DOCUMENT_QUESTION_LENGTH = 2_000;

export function validatePrompt(prompt) {
  if (typeof prompt !== "string" || prompt.trim().length === 0) {
    return "Prompt must be a non-empty string.";
  }
  if (prompt.length > MAX_PROMPT_LENGTH) {
    return `Prompt must be ${MAX_PROMPT_LENGTH.toLocaleString()} characters or fewer.`;
  }
  return null;
}

export function isPlaceholderGeminiKey(apiKey) {
  if (!apiKey) return true;
  const normalized = apiKey.trim().toLowerCase();
  return (
    normalized === "your_gemini_api_key" ||
    normalized === "replace_me" ||
    normalized.includes("placeholder")
  );
}

export function validateUpload(file) {
  if (!file) return "No file was provided.";
  if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
    return "Only JPG and PNG images are allowed.";
  }
  if (file.size > MAX_UPLOAD_SIZE) {
    return "Image must be 10 MB or smaller.";
  }
  return null;
}

export function validateDocumentQuestion(question) {
  if (typeof question !== "string" || question.trim().length === 0) {
    return "Enter a question about your team's documents.";
  }
  if (question.length > MAX_DOCUMENT_QUESTION_LENGTH) {
    return `Question must be ${MAX_DOCUMENT_QUESTION_LENGTH.toLocaleString()} characters or fewer.`;
  }
  return null;
}
