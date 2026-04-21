import { MongoClient } from "mongodb";

let client;
let db;

export async function getDb() {
  const uri = process.env.MONGO_URI;
  const name = process.env.DB_NAME;
  if (!uri || !name) {
    throw new Error("Missing MONGO_URI or DB_NAME");
  }
  if (!db) {
    client = new MongoClient(uri);
    await client.connect();
    db = client.db(name);
  }
  return db;
}

export async function getCollection(name) {
  const database = await getDb();
  return database.collection(name);
}

export async function ensureBooksIndexes() {
  const books = await getCollection("books");
  await books.createIndex({ isbn: 1 }, { unique: true });
}
