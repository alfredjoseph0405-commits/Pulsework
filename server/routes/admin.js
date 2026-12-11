import express from "express";
import AuditLog from "../models/AuditLog.js";
import User from "../models/User.js";
import Team from "../models/Team.js";
import { authenticate, requireRole } from "../middleware/auth.js";
import { disconnectUserSockets, emitTeamMemberChange } from "../realtime.js";
import { recordAuditEvent } from "../audit.js";

const router = express.Router();
const adminOnly = [authenticate, requireRole("admin")];
const allowedRoles = Team.MEMBER_ROLES;

function isValidRole(role) {
  return allowedRoles.includes(role);
}

function revokeSessions(user) {
  user.tokenVersion = (Number.isInteger(user.tokenVersion) ? user.tokenVersion : 0) + 1;
}

async function isLastAdmin(user, teamId) {
  if (user.role !== "admin") return false;
  const admins = await User.countDocuments({ teamId, role: "admin" });
  return admins <= 1;
}

router.get("/audit-logs", ...adminOnly, async (request, response, next) => {
  try {
    const logs = await AuditLog.find({ teamId: request.teamId })
      .sort({ createdAt: -1 })
      .limit(100)
      .select("createdAt action actorName actorEmail requestId targetType targetId targetLabel details")
      .lean();
    return response.json({ logs });
  } catch (error) {
    return next(error);
  }
});

router.get("/users", ...adminOnly, async (request, response, next) => {
  try {
    const users = await User.find({
      $or: [
        { teamId: request.teamId },
        { teamId: null },
        { teamId: { $exists: false } },
      ],
    })
      .select("_id name email role teamId")
      .sort({ createdAt: -1 })
      .lean();
    return response.json({
      users: users.map((user) => ({
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        isMember: user.teamId?.toString() === request.teamId.toString(),
      })),
    });
  } catch (error) {
    return next(error);
  }
});

router.post("/team/members", ...adminOnly, async (request, response, next) => {
  const email =
    typeof request.body?.email === "string" ? request.body.email.trim().toLowerCase() : "";
  const role = request.body?.role ?? "user";
  if (!email || email.length > 254 || !isValidRole(role)) {
    return response.status(400).json({ error: "Enter a valid registered email and role." });
  }

  try {
    const user = await User.findOne({ email }).select("_id name email role teamId tokenVersion");
    if (!user) return response.status(404).json({ error: "No registered account has that email." });
    if (user.teamId?.toString() === request.teamId.toString()) {
      return response.status(409).json({ error: "That account is already a team member." });
    }
    if (user.teamId) {
      return response.status(409).json({ error: "That account already belongs to another team." });
    }

    user.teamId = request.teamId;
    user.role = role;
    revokeSessions(user);
    await user.save();
    disconnectUserSockets(request.app.get("io"), user._id);
    await recordAuditEvent(request, {
      action: "team.member_added",
      targetType: "user",
      targetId: user._id,
      targetLabel: user.name,
      details: { role: user.role },
    });
    emitTeamMemberChange(request.app.get("io"), request.teamId, "added", {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isMember: true,
    }, request.user._id);
    return response.status(201).json({
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        isMember: true,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.patch("/users/:id/role", ...adminOnly, async (request, response, next) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) {
    return response.status(400).json({ error: "User ID is invalid." });
  }
  const { role } = request.body ?? {};
  if (!isValidRole(role)) {
    return response.status(400).json({ error: "Role must be user, manager, or admin." });
  }
  if (request.params.id === request.user._id.toString()) {
    return response.status(400).json({ error: "You cannot change your own role." });
  }

  try {
    const user = await User.findOne({
      _id: request.params.id,
      teamId: request.teamId,
    });
    if (!user) return response.status(404).json({ error: "Team member not found." });
    if (user.role === "admin" && role !== "admin" && await isLastAdmin(user, request.teamId)) {
      return response.status(409).json({ error: "The team must keep at least one admin." });
    }

    const previousRole = user.role;
    user.role = role;
    revokeSessions(user);
    await user.save();
    disconnectUserSockets(request.app.get("io"), user._id);
    await recordAuditEvent(request, {
      action: "team.role_changed",
      targetType: "user",
      targetId: user._id,
      targetLabel: user.name,
      details: { previousRole, role: user.role },
    });
    emitTeamMemberChange(request.app.get("io"), request.teamId, "role-updated", {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isMember: true,
    }, request.user._id);
    return response.json({
      user: {
        id: user._id.toString(),
        name: user.name,
        email: user.email,
        role: user.role,
        isMember: true,
      },
    });
  } catch (error) {
    return next(error);
  }
});

router.delete("/team/members/:id", ...adminOnly, async (request, response, next) => {
  if (!/^[a-f\d]{24}$/i.test(request.params.id)) {
    return response.status(400).json({ error: "User ID is invalid." });
  }
  if (request.params.id === request.user._id.toString()) {
    return response.status(400).json({ error: "You cannot remove yourself from the team." });
  }

  try {
    const user = await User.findOne({
      _id: request.params.id,
      teamId: request.teamId,
    });
    if (!user) return response.status(404).json({ error: "Team member not found." });
    if (await isLastAdmin(user, request.teamId)) {
      return response.status(409).json({ error: "The team must keep at least one admin." });
    }

    user.teamId = null;
    user.role = "user";
    revokeSessions(user);
    await user.save();
    disconnectUserSockets(request.app.get("io"), user._id);
    await recordAuditEvent(request, {
      action: "team.member_removed",
      targetType: "user",
      targetId: user._id,
      targetLabel: user.name,
    });
    emitTeamMemberChange(request.app.get("io"), request.teamId, "removed", {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      isMember: false,
    }, request.user._id);
    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
});

export default router;
