import jwt from "jsonwebtoken";

export function getJwtSecret() {
  const s = process.env.JWT_SECRET;
  if (!s) {
    throw new Error("Missing JWT_SECRET");
  }
  return s;
}

/** @param {{ username: string }} payload */
export function signToken(payload) {
  return jwt.sign(payload, getJwtSecret(), { expiresIn: "1h" });
}

/**
 * @param {string | undefined} authHeader - e.g. "Bearer eyJ..."
 * @returns {string | null}
 */
export function bearerFromAuthHeader(authHeader) {
  if (!authHeader || typeof authHeader !== "string") return null;
  const m = authHeader.match(/^Bearer\s+(\S+)/i);
  return m ? m[1] : null;
}

/** @param {string} token */
export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret());
}
