import { ObjectId, MongoServerError } from "mongodb";
import { getCollection } from "./db.mjs";

const SORT_FIELDS = new Set(["title", "year", "isbn", "createdAt"]);

function buildMatch(query) {
  const match = {};
  const titleQ = query.title && String(query.title).trim();
  const searchQ = query.q && String(query.q).trim();

  if (titleQ) {
    match.title = new RegExp(titleQ, "i");
  } else if (searchQ) {
    match.$or = [
      { title: new RegExp(searchQ, "i") },
      { isbn: new RegExp(searchQ, "i") },
    ];
  }

  if (query.genre && String(query.genre).trim()) {
    match.genre = new RegExp(String(query.genre).trim(), "i");
  }

  if (query.authorId && ObjectId.isValid(query.authorId)) {
    match.authorId = new ObjectId(query.authorId);
  }

  return match;
}

export async function listBooks(query = {}) {
  const skipValue = Number.isFinite(Number(query.skip))
    ? Math.max(0, parseInt(query.skip, 10))
    : null;

  const takeValue = Number.isFinite(Number(query.take))
    ? Math.min(100, Math.max(1, parseInt(query.take, 10)))
    : null;

  let skip = 0;
  let limit = 20;

  if (skipValue !== null && takeValue !== null) {
    skip = skipValue;
    limit = takeValue;
  } else {
    const page = Math.max(1, parseInt(query.page, 10) || 1);
    limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
    skip = (page - 1) * limit;
  }

  const sortField = SORT_FIELDS.has(query.sort) ? query.sort : "title";
  const sortOrder = query.order === "desc" ? -1 : 1;
  const match = buildMatch(query);

  const col = await getCollection("books");
  const pipeline = [
    { $match: match },
    { $sort: { [sortField]: sortOrder } },
    {
      $facet: {
        items: [
          { $skip: skip },
          { $limit: limit },
          {
            $lookup: {
              from: "authors",
              localField: "authorId",
              foreignField: "_id",
              as: "authorDocs",
            },
          },
          {
            $addFields: {
              author: {
                $cond: [
                  { $gt: [{ $size: "$authorDocs" }, 0] },
                  { $arrayElemAt: ["$authorDocs", 0] },
                  null,
                ],
              },
            },
          },
          { $project: { authorDocs: 0 } },
        ],
        total: [{ $count: "n" }],
      },
    },
  ];

  const [agg] = await col.aggregate(pipeline).toArray();
  const items = agg?.items ?? [];
  const total = agg?.total?.[0]?.n ?? 0;
  return { items, total, skip, limit };
}

export async function getBookById(id) {
  if (!ObjectId.isValid(id)) return null;
  const col = await getCollection("books");
  const [book] = await col
    .aggregate([
      { $match: { _id: new ObjectId(id) } },
      {
        $lookup: {
          from: "authors",
          localField: "authorId",
          foreignField: "_id",
          as: "authorDocs",
        },
      },
      {
        $addFields: {
          author: {
            $cond: [
              { $gt: [{ $size: "$authorDocs" }, 0] },
              { $arrayElemAt: ["$authorDocs", 0] },
              null,
            ],
          },
        },
      },
      { $project: { authorDocs: 0 } },
    ])
    .toArray();

  return book ?? null;
}

function validateBookPayload(body, partial = false) {
  const errors = [];

  if (!partial) {
    const t = String(body.title ?? "").trim();
    const i = String(body.isbn ?? "").trim();

    if (!t) errors.push({ field: "title", message: "title is required" });
    if (!i) errors.push({ field: "isbn", message: "isbn is required" });

    if (body.year === undefined || body.year === null || body.year === "") {
      errors.push({ field: "year", message: "year is required" });
    } else {
      const y = Number(body.year);
      if (!Number.isFinite(y) || y < 0 || y > 3000) {
        errors.push({ field: "year", message: "year must be a valid number" });
      }
    }

    if (!body.authorId || !ObjectId.isValid(String(body.authorId))) {
      errors.push({
        field: "authorId",
        message: "authorId must be a valid ObjectId",
      });
    }
  } else {
    if (body.title !== undefined && !String(body.title).trim()) {
      errors.push({ field: "title", message: "title cannot be empty" });
    }

    if (body.isbn !== undefined && !String(body.isbn).trim()) {
      errors.push({ field: "isbn", message: "isbn cannot be empty" });
    }

    if (body.year !== undefined && body.year !== null && body.year !== "") {
      const y = Number(body.year);
      if (!Number.isFinite(y) || y < 0 || y > 3000) {
        errors.push({ field: "year", message: "year must be a valid number" });
      }
    }

    if (
      body.authorId !== undefined &&
      !ObjectId.isValid(String(body.authorId))
    ) {
      errors.push({
        field: "authorId",
        message: "authorId must be a valid ObjectId",
      });
    }
  }

  if (errors.length) {
    return { errors };
  }

  const doc = {};
  if (!partial) {
    doc.title = String(body.title).trim();
    doc.isbn = String(body.isbn).trim();
    doc.year = Number(body.year);
    doc.authorId = new ObjectId(String(body.authorId));
  } else {
    if (body.title !== undefined) doc.title = String(body.title).trim();
    if (body.isbn !== undefined) doc.isbn = String(body.isbn).trim();
    if (body.year !== undefined && body.year !== null && body.year !== "") {
      doc.year = Number(body.year);
    }
    if (body.authorId !== undefined) {
      doc.authorId = new ObjectId(String(body.authorId));
    }
  }
  if (body.genre !== undefined) {
    doc.genre = String(body.genre).trim();
  }
  if (body.copies !== undefined) {
    const c = Number(body.copies);
    doc.copies = Number.isFinite(c) && c >= 0 ? Math.floor(c) : 0;
  }
  return { doc };
}

export async function createBook(body) {
  const v = validateBookPayload(body, false);
  if (v.errors) {
    return { error: { code: "VALIDATION_ERROR", details: v.errors } };
  }

  const authors = await getCollection("authors");
  const exists = await authors.findOne({ _id: v.doc.authorId });

  if (!exists) {
    return {
      error: {
        code: "AUTHOR_NOT_FOUND",
        message: "No author exists for the given authorId",
      },
    };
  }

  const col = await getCollection("books");
  const now = new Date();
  const insertDoc = {
    ...v.doc,
    copies: v.doc.copies ?? 1,
    genre: v.doc.genre ?? "",
    createdAt: now,
    updatedAt: now,
  };
  try {
    const r = await col.insertOne(insertDoc);
    return { id: r.insertedId };
  } catch (e) {
    if (e instanceof MongoServerError && e.code === 11000) {
      return {
        error: { code: "DUPLICATE_ISBN", message: "ISBN already exists" },
      };
    }
    throw e;
  }
}

export async function updateBook(id, body) {
  if (!ObjectId.isValid(id)) {
    return { error: { code: "VALIDATION_ERROR", message: "Invalid book id" } };
  }

  const v = validateBookPayload(body, true);
  if (v.errors) {
    return { error: { code: "VALIDATION_ERROR", details: v.errors } };
  }

  if (Object.keys(v.doc).length === 0) {
    return {
      error: { code: "VALIDATION_ERROR", message: "No fields to update" },
    };
  }

  if (v.doc.authorId) {
    const authors = await getCollection("authors");
    const exists = await authors.findOne({ _id: v.doc.authorId });
    if (!exists) {
      return {
        error: {
          code: "AUTHOR_NOT_FOUND",
          message: "No author exists for the given authorId",
        },
      };
    }
  }

  const col = await getCollection("books");
  const oid = new ObjectId(id);
  const existing = await col.findOne({ _id: oid });
  if (!existing) {
    return { notFound: true };
  }

  const updateDoc = { ...v.doc, updatedAt: new Date() };
  try {
    await col.updateOne({ _id: oid }, { $set: updateDoc });
  } catch (e) {
    if (e instanceof MongoServerError && e.code === 11000) {
      return {
        error: { code: "DUPLICATE_ISBN", message: "ISBN already exists" },
      };
    }
    throw e;
  }
  return { ok: true };
}

export async function deleteBook(id) {
  if (!ObjectId.isValid(id)) {
    return { error: { code: "VALIDATION_ERROR", message: "Invalid book id" } };
  }

  const col = await getCollection("books");
  const r = await col.deleteOne({ _id: new ObjectId(id) });

  if (r.deletedCount === 0) {
    return { notFound: true };
  }
  return { ok: true };
}
