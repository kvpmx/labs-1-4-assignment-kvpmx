import dotenv from "dotenv";
import { ApolloServer, gql } from "apollo-server-lambda";
import { GraphQLError } from "graphql";
import { ensureBooksIndexes } from "./lib/db.mjs";
import { listAuthors, createAuthor, getAuthorById } from "./lib/authors.mjs";
import {
  listBooks,
  getBookById,
  createBook,
  updateBook,
  deleteBook,
} from "./lib/books.mjs";

dotenv.config();

let indexesReady = false;

async function ensureIndexesOnce() {
  if (indexesReady) return;
  await ensureBooksIndexes();
  indexesReady = true;
}

function throwIfServiceError(result) {
  if (!result?.error) return;
  const { code, message, details } = result.error;
  let msg = message || code || "Request failed";
  if (code === "VALIDATION_ERROR" && details?.length) {
    msg = details.map((d) => d.message).join("; ");
  }
  throw new GraphQLError(msg, { extensions: { code } });
}

const typeDefs = gql`
  type Author {
    _id: ID!
    name: String!
    bio: String
    createdAt: String
  }

  type Book {
    _id: ID!
    title: String!
    isbn: String!
    year: Int!
    authorId: ID!
    genre: String
    copies: Int
    author: Author
    createdAt: String
    updatedAt: String
  }

  type BooksList {
    items: [Book!]!
    total: Int!
    skip: Int!
    limit: Int!
  }

  type Query {
    authors(
      q: String
      skip: Int
      take: Int
      sortField: String
      sortOrder: String
    ): [Author!]!
    author(id: ID!): Author
    books(
      q: String
      genre: String
      authorId: ID
      sort: String
      order: String
      page: Int
      limit: Int
      skip: Int
      take: Int
    ): BooksList!
    book(id: ID!): Book
  }

  type Mutation {
    createAuthor(name: String!, bio: String): Author!
    createBook(
      title: String!
      isbn: String!
      year: Int!
      authorId: ID!
      genre: String
      copies: Int
    ): Book!
    updateBook(
      id: ID!
      title: String
      isbn: String
      year: Int
      authorId: ID
      genre: String
      copies: Int
    ): Book!
    deleteBook(id: ID!): Boolean!
  }
`;

const authorResolvers = {
  _id: (p) => String(p._id),
  bio: (p) => p.bio ?? "",
  createdAt: (p) =>
    p.createdAt instanceof Date
      ? p.createdAt.toISOString()
      : p.createdAt
        ? String(p.createdAt)
        : null,
};

const bookResolvers = {
  _id: (p) => String(p._id),
  authorId: (p) => String(p.authorId),
  genre: (p) => p.genre ?? "",
  copies: (p) => p.copies ?? 0,
  createdAt: (p) =>
    p.createdAt instanceof Date
      ? p.createdAt.toISOString()
      : p.createdAt
        ? String(p.createdAt)
        : null,
  updatedAt: (p) =>
    p.updatedAt instanceof Date
      ? p.updatedAt.toISOString()
      : p.updatedAt
        ? String(p.updatedAt)
        : null,
};

const resolvers = {
  Author: authorResolvers,
  Book: bookResolvers,
  Query: {
    authors: async (_, { q, skip = 0, take = 100, sortField, sortOrder }) => {
      const { items } = await listAuthors({
        q,
        skip,
        take,
        sortField,
        sortOrder,
      });
      return items;
    },
    author: async (_, { id }) => getAuthorById(id),
    books: async (
      _,
      { q, genre, authorId, sort, order, page, limit, skip, take },
    ) => {
      const query = {};
      if (q != null && q !== "") query.q = q;
      if (genre != null && genre !== "") query.genre = genre;
      if (authorId != null && authorId !== "") query.authorId = authorId;
      if (sort != null) query.sort = sort;
      if (order != null) query.order = order;
      if (page != null) query.page = page;
      if (limit != null) query.limit = limit;
      if (skip != null) query.skip = skip;
      if (take != null) query.take = take;
      return listBooks(query);
    },
    book: async (_, { id }) => getBookById(id),
  },
  Mutation: {
    createAuthor: async (_, { name, bio }) => {
      const r = await createAuthor({ name, bio: bio ?? "" });
      throwIfServiceError(r);
      return r.author;
    },
    createBook: async (_, { title, isbn, year, authorId, genre, copies }) => {
      const body = { title, isbn, year, authorId };
      if (genre != null) body.genre = genre;
      if (copies != null) body.copies = copies;
      const r = await createBook(body);
      throwIfServiceError(r);
      return getBookById(String(r.id));
    },
    updateBook: async (
      _,
      { id, title, isbn, year, authorId, genre, copies },
    ) => {
      const body = {};
      if (title !== undefined) body.title = title;
      if (isbn !== undefined) body.isbn = isbn;
      if (year !== undefined) body.year = year;
      if (authorId !== undefined) body.authorId = authorId;
      if (genre !== undefined) body.genre = genre;
      if (copies !== undefined) body.copies = copies;
      const r = await updateBook(id, body);
      if (r.notFound) {
        throw new GraphQLError("Book not found", {
          extensions: { code: "NOT_FOUND" },
        });
      }
      throwIfServiceError(r);
      return getBookById(id);
    },
    deleteBook: async (_, { id }) => {
      const r = await deleteBook(id);
      if (r.notFound) {
        throw new GraphQLError("Book not found", {
          extensions: { code: "NOT_FOUND" },
        });
      }
      throwIfServiceError(r);
      return true;
    },
  },
};

const server = new ApolloServer({
  typeDefs,
  resolvers,
  context: async () => {
    await ensureIndexesOnce();
    return {};
  },
});

const apolloHandler = server.createHandler({
  cors: {
    origin: "*",
    credentials: true,
  },
});

/**
 * Netlify invokes functions with an event shaped like API Gateway but often
 * without `requestContext`. @vendia/serverless-express then cannot detect the
 * event source — patch so Apollo's handler runs (see Netlify community threads).
 */
export function handler(event, context, callback) {
  if (event && typeof event === "object" && !event.requestContext) {
    const fwd =
      event.headers?.["x-forwarded-for"] || event.headers?.["X-Forwarded-For"];
    event.requestContext = {
      identity: {
        sourceIp: typeof fwd === "string" ? fwd.split(",")[0].trim() : "",
      },
    };
  }
  return apolloHandler(event, context, callback);
}
