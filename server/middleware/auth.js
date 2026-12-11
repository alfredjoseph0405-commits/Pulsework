import { jwtVerify, SignJWT } from "jose";
import User from "../models/User.js";

export const AUTH_COOKIE_NAME = "pulseworks_auth";
const TOKEN_ISSUER = "pulseworks";
const TOKEN_AUDIENCE = "pulseworks-web";
const encoder = new TextEncoder();

export function getAuthCookieOptions() {
  const isProduction = process.env.NODE_ENV === "production";
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    path: "/",
    maxAge: 12 * 60 * 60 * 1000,
  };
}

export function isAuthConfigured() {
  const secret = process.env.JWT_SECRET;
  return Boolean(
    secret &&
      Buffer.byteLength(secret, "utf8") >= 32 &&
      !/(replace_with|replace_me|your_|placeholder|change_me|changeme)/i.test(secret),
  );
}

function getJwtKey() {
  return isAuthConfigured() ? encoder.encode(process.env.JWT_SECRET) : null;
}

export async function createAuthToken(user) {
  const key = getJwtKey();
  if (!key) throw new Error("JWT_SECRET must contain at least 32 characters.");

  return new SignJWT({
    ver: user.tokenVersion,
    role: user.role,
    team: user.teamId.toString(),
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setIssuer(TOKEN_ISSUER)
    .setAudience(TOKEN_AUDIENCE)
    .setSubject(user._id.toString())
    .setExpirationTime("12h")
    .sign(key);
}

export function getAuthCookie(request) {
  const cookie = request.headers.cookie
    ?.split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${AUTH_COOKIE_NAME}=`));
  return cookie?.slice(AUTH_COOKIE_NAME.length + 1) || null;
}

export async function verifyAuthToken(token) {
  const key = getJwtKey();
  if (!key) return null;

  const { payload } = await jwtVerify(token, key, {
    algorithms: ["HS256"],
    issuer: TOKEN_ISSUER,
    audience: TOKEN_AUDIENCE,
  });
  return payload;
}

export async function authenticate(request, response, next) {
  const token = getAuthCookie(request);
  if (!token) return response.status(401).json({ error: "Authentication is required." });
  if (!getJwtKey()) {
    return response.status(503).json({ error: "Authentication is not configured on the server." });
  }

  let payload;
  try {
    payload = await verifyAuthToken(token);
  } catch {
    return response.status(401).json({ error: "Your session is invalid or has expired." });
  }
  if (
    !payload?.sub ||
    !Number.isInteger(payload.ver) ||
    typeof payload.role !== "string" ||
    typeof payload.team !== "string"
  ) {
    return response.status(401).json({ error: "Your session is invalid or has expired." });
  }

  const user = await User.findById(payload.sub)
    .select("_id name email role tokenVersion teamId")
    .lean();
  if (!user || user.tokenVersion !== payload.ver) {
    return response.status(401).json({ error: "Your session is invalid or has expired." });
  }
  if (!user.teamId) {
    return response.status(403).json({ error: "Your account is not a member of this team." });
  }
  if (user.role !== payload.role || user.teamId.toString() !== payload.team) {
    return response.status(401).json({ error: "Your session is invalid or has expired." });
  }

  request.teamId = user.teamId;
  request.user = user;
  return next();
}

export function requireRole(...roles) {
  return (request, response, next) => {
    if (!request.user || !roles.includes(request.user.role)) {
      return response.status(403).json({ error: "You are not allowed to perform this action." });
    }
    return next();
  };
}
