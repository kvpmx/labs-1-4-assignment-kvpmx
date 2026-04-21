import { ObjectId } from "mongodb";
import { getCollection } from "./db.mjs";

export async function listAuthors(query = {}) {
  const col = await getCollection("authors");
  const { sortField = "name", sortOrder = "asc", skip = 0, take = 100 } = query;
  const allowed = new Set(["name", "createdAt"]);
  const field = allowed.has(sortField) ? sortField : "name";
  const dir = sortOrder === "desc" ? -1 : 1;
  const filter = {};
  if (query.q) {
    filter.name = new RegExp(String(query.q).trim(), "i");
  }
  const items = await col
    .find(filter)
    .sort({ [field]: dir })
    .skip(Math.max(0, skip))
    .limit(Math.min(200, Math.max(1, take)))
    .toArray();
  const total = await col.countDocuments(filter);
  return { items, total };
}

export async function getAuthorById(id) {
  if (!ObjectId.isValid(id)) return null;
  const col = await getCollection("authors");
  return col.findOne({ _id: new ObjectId(id) });
}

export async function createAuthor(body) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  if (!name) {
    return { error: { code: "VALIDATION_ERROR", message: "name is required" } };
  }
  const doc = {
    name,
    bio: typeof body.bio === "string" ? body.bio.trim() : "",
    createdAt: new Date(),
  };
  const col = await getCollection("authors");
  const r = await col.insertOne(doc);
  return { author: { ...doc, _id: r.insertedId } };
}
