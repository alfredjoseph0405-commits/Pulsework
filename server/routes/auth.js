import { promisify } from "node:util";
import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import express from "express";
import { rateLimit } from "express-rate-limit";
import User from "../models/User.js";
import { disconnectUserSockets } from "../realtime.js";
import { recordAuditEvent } from "../audit.js";
import {
  AUTH_COOKIE_NAME,
  authenticate,
  createAuthToken,
  getAuthCookie,
  isAuthConfigured,
  verifyAuthToken,
} from "../middleware/auth.js";

const router = express.Router();
const scrypt = promisify(scryptCallback);
const PASSWORD_HASH_LENGTH = 64;
const DUMMY_SALT = Buffer.alloc(16);
const DUMMY_HASH = Buffer.alloc(PASSWORD_HASH_LENGTH);

const authRateLimit = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many authentication attempts. Try again in 15 minutes." },
});

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 12 * 60 * 60 * 1000,
  };
}

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
  };
}

async function hashPassword(password, salt) {
  return scrypt(password, salt, PASSWORD_HASH_LENGTH, { maxmem: 64 * 1024 * 1024 });
}

function validEmail(email) {
  return typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validPassword(password) {
  return typeof password === "string" &&
    password.length >= 8 &&
    password.length <= 128;
}

router.post("/register", authRateLimit, async (request, response, next) => {
  if (!isAuthConfigured()) {
    return response.status(503).json({ error: "Authentication is not configured on the server." });
  }
  const { name, email, password } = request.body ?? {};
  if (
    typeof name !== "string" ||
    !name.trim() ||
    name.trim().length > 80 ||
    !validEmail(email) ||
    !validPassword(password)
  ) {
    return response.status(400).json({
      error: "Enter a name, valid email, and password between 8 and 128 characters.",
    });
  }

  try {
    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.exists({ email: normalizedEmail });
    if (existing) {
      return response.status(409).json({ error: "An account with that email already exists." });
    }

    const salt = randomBytes(16);
    const passwordHash = await hashPassword(password, salt);
    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash: passwordHash.toString("hex"),
      passwordSalt: salt.toString("hex"),
    });
    await recordAuditEvent(request, {
      action: "auth.registered",
      actor: user,
      targetType: "user",
      targetId: user._id,
      targetLabel: user.name,
    });
    return response.status(202).json({
      message: "Account created. Ask a team admin to add you before logging in.",
      user: publicUser(user),
    });
  } catch (error) {
    if (error.code === 11000) {
      return response.status(409).json({ error: "An account with that email already exists." });
    }
    return next(error);
  }
});

router.post("/login", authRateLimit, async (request, response, next) => {
  if (!isAuthConfigured()) {
    return response.status(503).json({ error: "Authentication is not configured on the server." });
  }
  const { email, password } = request.body ?? {};
  if (!validEmail(email) || !validPassword(password)) {
    await recordAuditEvent(request, {
      action: "auth.login_failed",
      targetType: "session",
      details: {
        attemptedEmail: typeof email === "string" ? email.trim().toLowerCase() : "",
      },
    });
    return response.status(401).json({ error: "Invalid email or password." });
  }

  try {
    const user = await User.findOne({ email: email.trim().toLowerCase() })
      .select("+passwordHash +passwordSalt");
    const salt = user ? Buffer.from(user.passwordSalt, "hex") : DUMMY_SALT;
    const expectedHash = user ? Buffer.from(user.passwordHash, "hex") : DUMMY_HASH;
    const suppliedHash = await hashPassword(password, salt);
    const passwordMatches =
      suppliedHash.length === expectedHash.length &&
      timingSafeEqual(suppliedHash, expectedHash);

    if (!user || !passwordMatches) {
      await recordAuditEvent(request, {
        action: "auth.login_failed",
        teamId: user?.teamId ?? null,
        actor: user ?? {
          email: validEmail(email) ? email.trim().toLowerCase() : "",
        },
        targetType: "session",
        details: {
          attemptedEmail: validEmail(email) ? email.trim().toLowerCase() : "",
        },
      });
      return response.status(401).json({ error: "Invalid email or password." });
    }
    if (!user.teamId) {
      await recordAuditEvent(request, {
        action: "auth.login_denied",
        actor: user,
        targetType: "session",
      });
      return response.status(403).json({
        error: "Your account is not a member of this team yet. Ask an admin to add you.",
      });
    }

    const token = await createAuthToken(user);
    response.cookie(AUTH_COOKIE_NAME, token, cookieOptions());
    await recordAuditEvent(request, {
      action: "auth.login_succeeded",
      actor: user,
      teamId: user.teamId,
      targetType: "session",
    });
    return response.json({ user: publicUser(user) });
  } catch (error) {
    return next(error);
  }
});

router.get("/me", authenticate, (request, response) => {
  response.json({ user: publicUser(request.user) });
});

router.post("/logout", async (request, response, next) => {
  const { maxAge: _maxAge, ...clearOptions } = cookieOptions();
  response.clearCookie(AUTH_COOKIE_NAME, clearOptions);
  const token = getAuthCookie(request);
  if (!token) return response.status(204).end();

  try {
    const payload = await verifyAuthToken(token);
    if (payload?.sub && Number.isInteger(payload.ver)) {
      const user = await User.findById(payload.sub)
        .select("_id name email teamId tokenVersion")
        .lean();
      const result = await User.updateOne(
        { _id: payload.sub, tokenVersion: payload.ver },
        { $inc: { tokenVersion: 1 } },
      );
      if (result.modifiedCount) {
        disconnectUserSockets(request.app.get("io"), payload.sub);
        await recordAuditEvent(request, {
          action: "auth.logout",
          actor: user,
          teamId: user?.teamId ?? null,
          targetType: "session",
        });
      }
    }
    return response.status(204).end();
  } catch (error) {
    if (error.code === "ERR_JWT_EXPIRED" || error.code?.startsWith("ERR_JWT_")) {
      return response.status(204).end();
    }
    return next(error);
  }
});

export default router;
