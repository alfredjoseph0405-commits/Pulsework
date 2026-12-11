import { randomUUID } from "node:crypto";

export function writeStructuredLog(level, event, fields = {}) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...fields,
  };
  const output = JSON.stringify(entry);
  if (level === "error") console.error(output);
  else if (level === "warn") console.warn(output);
  else console.log(output);
}

export function createRequestLogEntry(request, response, durationMs) {
  const status = response.statusCode;
  return {
    requestId: request.requestId,
    method: request.method,
    path: request.path,
    status,
    durationMs,
    actorId: request.user?._id?.toString?.() ?? null,
    role: request.user?.role ?? null,
    teamId: request.teamId?.toString?.() ?? null,
  };
}

export function safeErrorMessage(error) {
  if (typeof error?.message !== "string") return "Unknown server error.";
  return error.message
    .replace(/mongodb(?:\+srv)?:\/\/[^@\s]+@/gi, "mongodb+srv://[redacted]@")
    .slice(0, 300);
}

export function requestLogger(request, response, next) {
  request.requestId = randomUUID();
  const startedAt = Date.now();
  response.setHeader("X-Request-ID", request.requestId);
  response.on("finish", () => {
    const status = response.statusCode;
    const level = status >= 500 ? "error" : status >= 400 ? "warn" : "info";
    writeStructuredLog(level, "api.request", {
      ...createRequestLogEntry(request, response, Date.now() - startedAt),
    });
  });
  next();
}

export function logRequestError(request, error) {
  writeStructuredLog("error", "api.error", {
    requestId: request.requestId ?? null,
    method: request.method,
    path: request.path,
    errorName: error?.name ?? "Error",
    errorMessage: safeErrorMessage(error),
    errorCode: typeof error?.code === "string" || typeof error?.code === "number"
      ? error.code
      : null,
  });
}
