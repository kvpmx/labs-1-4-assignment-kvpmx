import express from "express";
import cors from "cors";
import { ensureBooksIndexes } from "./db.mjs";
import { ensureUsersIndexesOnce } from "./users.mjs";
import { sendError, mapServiceError } from "./http.mjs";
import { bearerFromAuthHeader, verifyToken } from "./jwtTokens.mjs";
import { listAuthors, createAuthor } from "./authors.mjs";
import {
  listBooks,
  getBookById,
  createBook,
  updateBook,
  deleteBook,
} from "./books.mjs";

let indexesReady = false;

async function ensureIndexesOnce() {
  if (indexesReady) return;
  await ensureBooksIndexes();
  await ensureUsersIndexesOnce();
  indexesReady = true;
}

function normalizeApiPath(req, res, next) {
  const raw = req.originalUrl || req.url;
  const qIndex = raw.indexOf("?");
  const pathOnly = qIndex >= 0 ? raw.slice(0, qIndex) : raw;
  const qs = qIndex >= 0 ? raw.slice(qIndex) : "";
  let p = pathOnly;
  const marker = "/.netlify/functions/api";
  const idx = p.indexOf(marker);
  if (idx !== -1) {
    p = p.slice(idx + marker.length) || "/";
  } else if (p.startsWith("/api")) {
    p = p.slice(4) || "/";
  }
  if (!p.startsWith("/")) p = "/" + p;
  req.url = p + qs;
  next();
}

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

function requireJwt(req, res, next) {
  const token = bearerFromAuthHeader(req.headers.authorization);
  if (!token) {
    return sendError(
      res,
      401,
      "UNAUTHORIZED",
      "Unauthorized: No token provided",
    );
  }
  try {
    const payload = verifyToken(token);
    req.user = typeof payload === "object" && payload !== null ? payload : {};
    next();
  } catch {
    return sendError(res, 403, "FORBIDDEN", "Forbidden: Invalid token");
  }
}

export function createApp() {
  const app = express();

  app.use(
    cors({
      origin: "*",
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"],
    }),
  );
  app.use(express.json({ limit: "1mb" }));
  app.use(normalizeApiPath);

  app.use(
    asyncHandler(async (req, res, next) => {
      if (req.method === "OPTIONS") {
        return next();
      }
      try {
        await ensureIndexesOnce();
        next();
      } catch (e) {
        return sendError(
          res,
          500,
          "DB_CONFIG_ERROR",
          e.message || "Database configuration failed",
        );
      }
    }),
  );

  app.get("/", requireJwt, (req, res) => {
    res.json({
      name: "library-api",
      endpoints: ["/authors", "/books"],
    });
  });

  app.get(
    "/authors",
    requireJwt,
    asyncHandler(async (req, res) => {
      const skip = req.query.skip != null ? parseInt(req.query.skip, 10) : 0;
      const take = req.query.take != null ? parseInt(req.query.take, 10) : 100;
      const { items, total } = await listAuthors({
        q: req.query.q,
        sortField: req.query.sortField,
        sortOrder: req.query.sortOrder,
        skip: Number.isFinite(skip) ? skip : 0,
        take: Number.isFinite(take) ? take : 100,
      });
      res.json({ items, total });
    }),
  );

  app.post(
    "/authors",
    requireJwt,
    asyncHandler(async (req, res) => {
      if (req.body == null || typeof req.body !== "object") {
        return sendError(res, 400, "INVALID_JSON", "Request body must be JSON");
      }
      const r = await createAuthor(req.body);
      if (r.error) {
        return mapServiceError(res, r.error);
      }
      res.status(201).json(r.author);
    }),
  );

  function booksCollectionRouter() {
    const r = express.Router({ mergeParams: true });

    r.get(
      "/",
      requireJwt,
      asyncHandler(async (req, res) => {
        const { items, total, skip, limit } = await listBooks(req.query);
        res.json({
          items,
          total,
          skip,
          limit,
          page: limit > 0 ? Math.floor(skip / limit) + 1 : 1,
        });
      }),
    );

    r.post(
      "/",
      requireJwt,
      asyncHandler(async (req, res) => {
        if (req.body == null || typeof req.body !== "object") {
          return sendError(
            res,
            400,
            "INVALID_JSON",
            "Request body must be JSON",
          );
        }
        const result = await createBook(req.body);
        if (result.error) {
          return mapServiceError(res, result.error);
        }
        const book = await getBookById(String(result.id));
        res.status(201).json(book);
      }),
    );

    r.get(
      "/:id",
      requireJwt,
      asyncHandler(async (req, res) => {
        const book = await getBookById(req.params.id);
        if (!book) {
          return sendError(res, 404, "NOT_FOUND", "Book not found");
        }
        res.json(book);
      }),
    );

    r.put(
      "/:id",
      requireJwt,
      asyncHandler(async (req, res) => {
        if (req.body == null || typeof req.body !== "object") {
          return sendError(
            res,
            400,
            "INVALID_JSON",
            "Request body must be JSON",
          );
        }
        const result = await updateBook(req.params.id, req.body);
        if (result.notFound) {
          return sendError(res, 404, "NOT_FOUND", "Book not found");
        }
        if (result.error) {
          return mapServiceError(res, result.error);
        }
        const book = await getBookById(req.params.id);
        res.json(book);
      }),
    );

    r.delete(
      "/:id",
      requireJwt,
      asyncHandler(async (req, res) => {
        const result = await deleteBook(req.params.id);
        if (result.notFound) {
          return sendError(res, 404, "NOT_FOUND", "Book not found");
        }
        if (result.error) {
          return mapServiceError(res, result.error);
        }
        res.json({ deleted: true, id: req.params.id });
      }),
    );

    return r;
  }

  const booksRouter = booksCollectionRouter();
  app.use("/books", booksRouter);

  app.use((req, res) => {
    sendError(res, 404, "NOT_FOUND", "Not found");
  });

  app.use((err, req, res, next) => {
    if (res.headersSent) {
      next(err);
      return;
    }
    sendError(res, 500, "INTERNAL_ERROR", err.message || "Server error");
  });

  return app;
}
