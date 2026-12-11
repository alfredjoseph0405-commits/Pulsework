import AuditLog from "./models/AuditLog.js";
import { writeStructuredLog } from "./logging.js";

const allowedDetailFields = [
  "changedFields",
  "previousRole",
  "role",
  "previousStatus",
  "status",
  "attemptedEmail",
];

export function sanitizeAuditDetails(details = {}) {
  const safeDetails = {};
  for (const field of allowedDetailFields) {
    const value = details[field];
    if (field === "changedFields" && Array.isArray(value)) {
      safeDetails.changedFields = value
        .filter((item) => typeof item === "string")
        .map((item) => item.slice(0, 40))
        .slice(0, 20);
    } else if (typeof value === "string") {
      safeDetails[field] = value.slice(0, field === "attemptedEmail" ? 254 : 40);
    }
  }
  return safeDetails;
}

export async function recordAuditEvent(request, event) {
  const actor = event.actor ?? request.user ?? null;
  try {
    await AuditLog.create({
      teamId: event.teamId ?? request.teamId ?? null,
      actorId: actor?._id ?? actor?.id ?? null,
      actorName: typeof actor?.name === "string" ? actor.name.slice(0, 80) : "",
      actorEmail: typeof actor?.email === "string" ? actor.email.slice(0, 254) : "",
      requestId: request.requestId ?? "",
      action: event.action,
      targetType: event.targetType ?? "",
      targetId: event.targetId?.toString?.() ?? "",
      targetLabel: typeof event.targetLabel === "string"
        ? event.targetLabel.slice(0, 160)
        : "",
      details: sanitizeAuditDetails(event.details),
    });
  } catch (error) {
    writeStructuredLog("error", "audit.write_failed", {
      requestId: request.requestId ?? null,
      action: event.action,
      errorName: error?.name ?? "Error",
      errorCode: typeof error?.code === "string" || typeof error?.code === "number"
        ? error.code
        : null,
    });
  }
}
