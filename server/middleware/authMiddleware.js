// Verifies JWTs and attaches the current persisted user's authorization claims.
import jwt from "jsonwebtoken";
import User from "../models/User.js";
import { HttpError, asyncHandler } from "../utils/http.js";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new HttpError(500, "JWT_SECRET must be configured with at least 32 bytes.");
  }
  return secret;
}

export const authenticateToken = asyncHandler(async (req, _res, next) => {
  const authorization = req.get("authorization");
  if (!authorization?.startsWith("Bearer ")) throw new HttpError(401, "A bearer token is required.");

  const secret = getJwtSecret();
  let claims;
  try {
    claims = jwt.verify(authorization.slice(7), secret);
  } catch {
    throw new HttpError(401, "The access token is invalid or expired.");
  }

  if (typeof claims !== "object" || typeof claims.sub !== "string") {
    throw new HttpError(401, "The access token is invalid or expired.");
  }
  const user = await User.findById(claims.sub).select("_id role name email organizationName");
  if (!user) throw new HttpError(401, "The account associated with this token no longer exists.");
  req.user = user;
  next();
});

export function requireRoles(...roles) {
  return (req, _res, next) => {
    if (!req.user || !roles.includes(req.user.role)) return next(new HttpError(403, "You do not have permission to perform this action."));
    return next();
  };
}

export function createAccessToken(user) {
  return jwt.sign({ role: user.role }, getJwtSecret(), { subject: user.id, expiresIn: "8h" });
}
