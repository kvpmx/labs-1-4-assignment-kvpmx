import dotenv from "dotenv";
import {
  corsHeaders,
  lambdaCorsPreflightResponse,
  lambdaJsonResponse,
} from "./lib/http.mjs";
import { signToken } from "./lib/jwtTokens.mjs";
import {
  ensureUsersIndexesOnce,
  findUserByUsername,
  verifyPassword,
} from "./lib/users.mjs";

dotenv.config();

export const handler = async (event) => {
  const method = event.httpMethod || "GET";

  if (method === "OPTIONS") {
    return lambdaCorsPreflightResponse();
  }

  if (method !== "POST") {
    return {
      statusCode: 405,
      headers: corsHeaders(),
      body: "Method Not Allowed",
    };
  }

  let body;
  try {
    body = event.body ? JSON.parse(event.body) : {};
  } catch {
    return lambdaJsonResponse(400, { error: "Invalid JSON" });
  }

  const username = body.username;
  const password = body.password;

  try {
    await ensureUsersIndexesOnce();
    const user = await findUserByUsername(username);
    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      return lambdaJsonResponse(401, { error: "Invalid credentials" });
    }

    const token = signToken({ username: user.username });
    return lambdaJsonResponse(200, { token });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return lambdaJsonResponse(500, {
      error: msg.includes("JWT_SECRET")
        ? "Server misconfigured"
        : msg.includes("MONGO_URI") || msg.includes("DB_NAME")
          ? "Database not configured"
          : msg,
    });
  }
};
