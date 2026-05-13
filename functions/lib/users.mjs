import bcrypt from "bcryptjs";
import { MongoServerError } from "mongodb";
import { getCollection } from "./db.mjs";

const BCRYPT_ROUNDS = 10;
const MIN_USERNAME = 1;
const MIN_PASSWORD = 6;

export async function ensureUsersIndexes() {
  const col = await getCollection("users");
  await col.createIndex({ username: 1 }, { unique: true });
}

let usersIndexesReady = false;

export async function ensureUsersIndexesOnce() {
  if (usersIndexesReady) return;
  await ensureUsersIndexes();
  usersIndexesReady = true;
}

function normalizeUsername(username) {
  return typeof username === "string" ? username.trim() : "";
}

/**
 * @returns {{ user?: { _id: unknown, username: string }, error?: { code: string, message: string } }}
 */
export async function createUser({ username, password }) {
  const u = normalizeUsername(username);
  const p = typeof password === "string" ? password : "";
  if (u.length < MIN_USERNAME) {
    return {
      error: { code: "VALIDATION_ERROR", message: "username is required" },
    };
  }
  if (p.length < MIN_PASSWORD) {
    return {
      error: {
        code: "VALIDATION_ERROR",
        message: `password must be at least ${MIN_PASSWORD} characters`,
      },
    };
  }

  const passwordHash = await bcrypt.hash(p, BCRYPT_ROUNDS);
  const doc = {
    username: u,
    passwordHash,
    createdAt: new Date(),
  };

  const col = await getCollection("users");
  try {
    const r = await col.insertOne(doc);
    return { user: { _id: r.insertedId, username: u } };
  } catch (e) {
    if (e instanceof MongoServerError && e.code === 11000) {
      return {
        error: {
          code: "USERNAME_TAKEN",
          message: "Username already registered",
        },
      };
    }
    throw e;
  }
}

export async function findUserByUsername(username) {
  const u = normalizeUsername(username);
  if (!u) return null;
  const col = await getCollection("users");
  return col.findOne({ username: u });
}

export async function verifyPassword(plain, passwordHash) {
  if (!plain || !passwordHash) return false;
  return bcrypt.compare(String(plain), String(passwordHash));
}
