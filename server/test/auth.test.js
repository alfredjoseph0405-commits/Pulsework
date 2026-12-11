import { test } from "@jest/globals";
import assert from "node:assert/strict";
import {
  createAuthToken,
  getAuthCookieOptions,
  isAuthConfigured,
  requireRole,
  verifyAuthToken,
} from "../middleware/auth.js";
import {
  canManageTaskDetails,
  taskAccessFilter,
  validateTaskPatch,
} from "../middleware/authorize.js";
import { emitTaskChange, emitTeamMemberChange } from "../realtime.js";

test("auth cookies use secure cross-site settings only in production", () => {
  const previousEnvironment = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    assert.deepEqual(
      { secure: getAuthCookieOptions().secure, sameSite: getAuthCookieOptions().sameSite },
      { secure: true, sameSite: "none" },
    );

    process.env.NODE_ENV = "development";
    assert.deepEqual(
      { secure: getAuthCookieOptions().secure, sameSite: getAuthCookieOptions().sameSite },
      { secure: false, sameSite: "lax" },
    );
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});

test("JWT sessions are signed, scoped to this app, and reject tampering", async () => {
  const previousSecret = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";

  try {
    const token = await createAuthToken({
      _id: { toString: () => "user-123" },
      teamId: { toString: () => "team-123" },
      role: "user",
      tokenVersion: 4,
    });
    const payload = await verifyAuthToken(token);
    assert.equal(payload.sub, "user-123");
    assert.equal(payload.ver, 4);
    assert.equal(payload.role, "user");
    assert.equal(payload.team, "team-123");
    const [header, claims, signature] = token.split(".");
    const replacement = signature[0] === "a" ? "b" : "a";
    await assert.rejects(verifyAuthToken(`${header}.${claims}.${replacement}${signature.slice(1)}`));
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("JWT configuration rejects weak and copied example secrets", () => {
  const previousSecret = process.env.JWT_SECRET;
  try {
    process.env.JWT_SECRET = "replace_with_a_random_secret_at_least_32_characters_long";
    assert.equal(isAuthConfigured(), false);
    process.env.JWT_SECRET = "short";
    assert.equal(isAuthConfigured(), false);
    process.env.JWT_SECRET = "0123456789abcdef0123456789abcdef";
    assert.equal(isAuthConfigured(), true);
  } finally {
    if (previousSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = previousSecret;
  }
});

test("regular users see only assigned tasks while managers and admins see the team", () => {
  const teamId = "team-123";
  assert.deepEqual(taskAccessFilter(teamId, { role: "user", _id: "user-123" }), {
    teamId,
    assignee: "user-123",
  });
  assert.deepEqual(taskAccessFilter(teamId, { role: "manager", _id: "manager-123" }), { teamId });
  assert.deepEqual(taskAccessFilter(teamId, { role: "admin", _id: "admin-123" }), { teamId });
});

test("managers and admins may edit details while users may only update task status", () => {
  assert.equal(canManageTaskDetails("manager"), true);
  assert.equal(canManageTaskDetails("admin"), true);
  assert.equal(canManageTaskDetails("user"), false);
  assert.equal(validateTaskPatch("user", { status: "Completed" }), null);
  assert.equal(validateTaskPatch("user", { status: "Not started" }), null);
  assert.equal(validateTaskPatch("user", { title: "Not allowed" }), "Users can only update a task's status.");
  assert.equal(validateTaskPatch("user", { status: "Completed", title: "Not allowed" }), "Users can only update a task's status.");
  assert.equal(validateTaskPatch("user", { status: "Done" }), "Status must be Not started, In Progress, or Completed.");
});

test("only admins pass the user-management role check", () => {
  const denied = {};
  const response = {
    status(code) {
      denied.status = code;
      return this;
    },
    json(body) {
      denied.body = body;
      return this;
    },
  };
  let nextCalled = false;

  requireRole("admin")({ user: { role: "manager" } }, response, () => {
    nextCalled = true;
  });
  assert.equal(denied.status, 403);
  assert.equal(nextCalled, false);

  requireRole("admin")({ user: { role: "admin" } }, response, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test("task realtime events reach managers and only the assigned users", () => {
  const emitted = [];
  function broadcaster(rooms) {
    return {
      to(room) {
        return broadcaster([...rooms, room]);
      },
      emit(eventName, payload) {
        emitted.push({ rooms, eventName, payload });
      },
    };
  }
  const io = {
    to(room) {
      return broadcaster([room]);
    },
  };

  emitTaskChange(
    io,
    "updated",
    {
      _id: "task-1",
      teamId: "team-1",
      assignee: "user-2",
      title: "Prepare report",
      status: "In Progress",
    },
    {
      actorId: "manager-1",
      previousAssigneeId: "user-1",
      previousStatus: "Not started",
    },
  );

  assert.deepEqual(
    emitted
      .filter(({ eventName }) => eventName === "task:change")
      .map(({ rooms, payload }) => [rooms[0], payload.action]),
    [
      ["team-managers:team-1", "updated"],
      ["team-member:team-1:user-1", "removed"],
      ["team-member:team-1:user-2", "updated"],
    ],
  );
  const notification = emitted.find(({ eventName }) => eventName === "notification:new");
  assert.deepEqual(notification.rooms, [
    "team-managers:team-1",
    "team-member:team-1:user-2",
    "team-member:team-1:user-1",
  ]);
  assert.equal(notification.payload.actorId, "manager-1");
  assert.equal(notification.payload.message, "Task assignment changed: Prepare report");
});

test("team membership changes are broadcast only to team admins", () => {
  const emitted = [];
  const io = {
    to(room) {
      return {
        emit(eventName, payload) {
          emitted.push({ room, eventName, payload });
        },
      };
    },
  };

  emitTeamMemberChange(
    io,
    "team-1",
    "added",
    { id: "user-1", name: "User One", email: "user@example.com", role: "user", isMember: true },
    "admin-1",
  );

  assert.deepEqual(
    emitted.map(({ room, eventName, payload }) => [room, eventName, payload.actorId]),
    [
      ["team-admins:team-1", "team:member-change", "admin-1"],
      ["team-admins:team-1", "notification:new", "admin-1"],
    ],
  );
  assert.equal(emitted[1].payload.message, "Member added: User One");
});
