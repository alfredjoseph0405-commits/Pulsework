import { randomUUID } from "node:crypto";
import { Server } from "socket.io";
import User from "./models/User.js";
import { getAuthCookie, verifyAuthToken } from "./middleware/auth.js";
import { writeStructuredLog } from "./logging.js";

const MANAGEMENT_ROOM_PREFIX = "team-managers:";
const ADMIN_ROOM_PREFIX = "team-admins:";
const MEMBER_ROOM_PREFIX = "team-member:";
const ACCOUNT_ROOM_PREFIX = "account:";

function idString(value) {
  return value?.toString?.() ?? "";
}

function emitToRooms(io, rooms, eventName, payload) {
  const uniqueRooms = [...new Set(rooms.filter(Boolean))];
  if (uniqueRooms.length === 0) return;

  let broadcaster = io.to(uniqueRooms[0]);
  for (const room of uniqueRooms.slice(1)) {
    broadcaster = broadcaster.to(room);
  }
  broadcaster.emit(eventName, payload);
}

function notificationId() {
  return randomUUID();
}

function emitNotification(io, rooms, { actorId, message, taskId = null, type = "task" }) {
  emitToRooms(io, rooms, "notification:new", {
    id: notificationId(),
    type,
    actorId: idString(actorId),
    taskId,
    message,
    createdAt: new Date().toISOString(),
  });
}

export function createRealtimeServer(httpServer, allowedOrigins) {
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
        return callback(new Error("Origin is not allowed."));
      },
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const origin = socket.handshake.headers.origin;
    if (origin && !allowedOrigins.includes(origin)) {
      return next(new Error("Origin is not allowed."));
    }

    const token = getAuthCookie(socket.request);
    if (!token) return next(new Error("Authentication is required."));

    let payload;
    try {
      payload = await verifyAuthToken(token);
    } catch {
      return next(new Error("Your session is invalid or has expired."));
    }
    if (
      !payload?.sub ||
      !Number.isInteger(payload.ver) ||
      typeof payload.role !== "string" ||
      typeof payload.team !== "string"
    ) {
      return next(new Error("Your session is invalid or has expired."));
    }

    let user;
    try {
      user = await User.findById(payload.sub)
        .select("_id role tokenVersion teamId")
        .lean();
    } catch (error) {
      writeStructuredLog("error", "realtime.session_verification_failed", {
        errorName: error?.name ?? "Error",
        errorCode: typeof error?.code === "string" || typeof error?.code === "number"
          ? error.code
          : null,
      });
      return next(new Error("Could not verify your session."));
    }

    if (
      !user ||
      !user.teamId ||
      user.tokenVersion !== payload.ver ||
      user.role !== payload.role ||
      idString(user.teamId) !== payload.team
    ) {
      return next(new Error("Your session is invalid or has expired."));
    }

    socket.data.userId = idString(user._id);
    socket.data.teamId = idString(user.teamId);
    socket.data.role = user.role;
    return next();
  });

  io.on("connection", (socket) => {
    const teamRoom = `${MANAGEMENT_ROOM_PREFIX}${socket.data.teamId}`;
    if (["admin", "manager"].includes(socket.data.role)) {
      socket.join(teamRoom);
    } else {
      socket.join(`${MEMBER_ROOM_PREFIX}${socket.data.teamId}:${socket.data.userId}`);
    }
    if (socket.data.role === "admin") {
      socket.join(`${ADMIN_ROOM_PREFIX}${socket.data.teamId}`);
    }
    socket.join(`${ACCOUNT_ROOM_PREFIX}${socket.data.userId}`);
  });

  return io;
}

export function emitTaskChange(io, action, task, {
  actorId = null,
  previousAssigneeId = null,
  previousStatus = null,
} = {}) {
  if (!io || !task) return;

  const taskData = typeof task.toObject === "function" ? task.toObject() : task;
  const taskId = idString(taskData._id);
  const teamId = idString(taskData.teamId);
  const currentAssigneeId = idString(taskData.assignee);
  const event = { action, task: taskData, taskId, actorId: idString(actorId) };

  io.to(`${MANAGEMENT_ROOM_PREFIX}${teamId}`).emit("task:change", event);

  if (
    previousAssigneeId &&
    idString(previousAssigneeId) !== currentAssigneeId
  ) {
    io.to(`${MEMBER_ROOM_PREFIX}${teamId}:${idString(previousAssigneeId)}`)
      .emit("task:change", { action: "removed", taskId, actorId: idString(actorId) });
  }

  if (currentAssigneeId) {
    const memberRoom = `${MEMBER_ROOM_PREFIX}${teamId}:${currentAssigneeId}`;
    if (action === "deleted") {
      io.to(memberRoom).emit("task:change", { action: "removed", taskId, actorId: idString(actorId) });
    } else {
      io.to(memberRoom).emit("task:change", event);
    }
  }

  const title = typeof taskData.title === "string" ? taskData.title : "Task";
  let message;
  if (action === "created") {
    message = `New task assigned: ${title}`;
  } else if (action === "deleted") {
    message = `Task deleted: ${title}`;
  } else if (
    previousAssigneeId &&
    idString(previousAssigneeId) !== currentAssigneeId
  ) {
    message = `Task assignment changed: ${title}`;
  } else if (previousStatus && previousStatus !== taskData.status) {
    message = `${title} status changed to ${taskData.status}`;
  } else {
    message = `Task updated: ${title}`;
  }

  const notificationRooms = [`${MANAGEMENT_ROOM_PREFIX}${teamId}`];
  if (currentAssigneeId) {
    notificationRooms.push(`${MEMBER_ROOM_PREFIX}${teamId}:${currentAssigneeId}`);
  }
  if (
    previousAssigneeId &&
    idString(previousAssigneeId) !== currentAssigneeId
  ) {
    notificationRooms.push(`${MEMBER_ROOM_PREFIX}${teamId}:${idString(previousAssigneeId)}`);
  }
  emitNotification(io, notificationRooms, {
    actorId,
    message,
    taskId,
  });
}

export function emitTeamMemberChange(io, teamId, action, user, actorId) {
  if (!io || !teamId || !user) return;

  const userData = {
    id: idString(user.id ?? user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    isMember: user.isMember,
  };
  const adminRoom = `${ADMIN_ROOM_PREFIX}${idString(teamId)}`;
  io.to(adminRoom).emit("team:member-change", { action, user: userData, actorId: idString(actorId) });

  const message = action === "added"
    ? `Member added: ${userData.name}`
    : action === "removed"
      ? `Member removed: ${userData.name}`
      : `Member role updated: ${userData.name} is now ${userData.role}`;
  emitNotification(io, [adminRoom], {
    actorId,
    message,
    type: "team",
  });
}

export function disconnectUserSockets(io, userId) {
  if (io && userId) {
    io.in(`${ACCOUNT_ROOM_PREFIX}${idString(userId)}`).disconnectSockets(true);
  }
}
