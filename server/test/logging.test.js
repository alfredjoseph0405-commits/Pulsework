import { expect, test } from "@jest/globals";
import assert from "node:assert/strict";
import { sanitizeAuditDetails } from "../audit.js";
import { createRequestLogEntry, safeErrorMessage } from "../logging.js";

test("audit details retain only approved, bounded metadata", () => {
  const details = sanitizeAuditDetails({
    changedFields: ["title", "status", { password: "secret" }, "x".repeat(50)],
    previousRole: "user",
    role: "manager",
    attemptedEmail: "person@example.com",
    password: "must-not-be-recorded",
  });

  assert.deepEqual(details, {
    changedFields: ["title", "status", "x".repeat(40)],
    previousRole: "user",
    role: "manager",
    attemptedEmail: "person@example.com",
  });
  assert.equal(Object.hasOwn(details, "password"), false);
});

test("request log entries exclude query strings, headers, and request bodies", () => {
  const entry = createRequestLogEntry(
    {
      requestId: "request-1",
      method: "POST",
      path: "/api/auth/login",
      originalUrl: "/api/auth/login?token=secret",
      headers: { authorization: "Bearer secret" },
      body: { password: "secret" },
      user: { _id: "user-1", role: "admin" },
      teamId: "team-1",
    },
    { statusCode: 200 },
    12,
  );

  assert.deepEqual(entry, {
    requestId: "request-1",
    method: "POST",
    path: "/api/auth/login",
    status: 200,
    durationMs: 12,
    actorId: "user-1",
    role: "admin",
    teamId: "team-1",
  });
});

test("error messages redact MongoDB credentials", () => {
  expect(
    safeErrorMessage(new Error("Cannot connect to mongodb+srv://dbuser:secret@cluster.mongodb.net/db")),
  ).toBe("Cannot connect to mongodb+srv://[redacted]@cluster.mongodb.net/db");
});
