import dotenv from "dotenv";
import {
  corsHeaders,
  lambdaCorsPreflightResponse,
  lambdaJsonResponse,
} from "./lib/http.mjs";
import { getJwtSecret, signToken } from "./lib/jwtTokens.mjs";
import { createUser, ensureUsersIndexesOnce } from "./lib/users.mjs";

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

  try {
    getJwtSecret();
  } catch {
    return lambdaJsonResponse(500, { error: "Server misconfigured" });
  }

  await ensureUsersIndexesOnce();

  try {
    const result = await createUser({
      username: body.username,
      password: body.password,
    });
    if (result.error) {
      if (result.error.code === "USERNAME_TAKEN") {
        return lambdaJsonResponse(409, {
          error: result.error.message,
        });
      }
      return lambdaJsonResponse(400, { error: result.error.message });
    }

    const token = signToken({ username: result.user.username });
    return lambdaJsonResponse(201, { token });
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (msg.includes("Missing MONGO_URI") || msg.includes("Missing DB_NAME")) {
      return lambdaJsonResponse(500, { error: "Database not configured" });
    }
    return lambdaJsonResponse(500, { error: msg });
  }
};
