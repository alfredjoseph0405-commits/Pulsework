import sanitizeHtml from "sanitize-html";

export function sanitizeAiResponse(value) {
  if (typeof value !== "string") return "";

  return sanitizeHtml(value, {
    allowedTags: [],
    allowedAttributes: {},
    disallowedTagsMode: "discard",
  })
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim();
}
