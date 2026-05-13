# Library catalog (GraphQL)

A small **library management** demo: browse, filter, paginate, and edit **books** in the browser without full page reloads, backed by **MongoDB** and a **GraphQL API** on a **Netlify Function** (`apollo-server-lambda`).

**Laboratory theme:** MongoDB, Netlify Functions, and GraphQL wiring a static UI to a serverless backend.

**Live site:** [https://kvpmx-library-graphql.netlify.app/](https://kvpmx-library-graphql.netlify.app/)

---

## What it does

- **Authors** are stored as parent documents; **books** reference an author (`authorId`).
- The **frontend** (`public/`) loads authors into dropdowns, lists books in a sortable/filterable catalog, and supports adding authors, adding books, **inline edits** (modal), and **delete** with confirmation—all via `fetch()` `POST` requests to **`/graphql`** with JSON bodies `{ "query", "variables" }`.
- **Netlify** serves the static site from `public/` and rewrites `/graphql` to `/.netlify/functions/graphql` (see `netlify.toml`).

---

## Tech stack

| Layer      | Details                                                                 |
| ---------- | ----------------------------------------------------------------------- |
| UI         | HTML, Bootstrap 5, vanilla ES modules (`public/app.js`)                 |
| API        | GraphQL schema + resolvers in `functions/graphql.mjs` (Apollo Server 3) |
| Serverless | Netlify Function `functions/graphql.mjs` → `apollo-server-lambda`       |
| Data       | MongoDB (`mongodb` driver), collections `authors` and `books`           |

---

## Project layout

| Path                    | Role                                                                    |
| ----------------------- | ----------------------------------------------------------------------- |
| `public/`               | Static site: `index.html`, `app.js`, styles                             |
| `functions/graphql.mjs` | Netlify handler: GraphQL schema, resolvers, Apollo Lambda handler       |
| `functions/lib/`        | DB access (`db.mjs`), author/book services (`authors.mjs`, `books.mjs`) |
| `netlify.toml`          | Publish dir, functions dir, `/graphql` → function rewrite               |
| `.env.example`          | Required environment variable names                                     |

---

## Prerequisites

- **Node.js** (LTS recommended)
- A **MongoDB** database (e.g. [MongoDB Atlas](https://www.mongodb.com/cloud/atlas)) and connection string

---

## Run locally

1. **Install dependencies**

   ```bash
   npm install
   ```

2. **Configure environment**

   Copy `.env.example` to `.env` and set:
   - `MONGO_URI` — MongoDB connection URI
   - `DB_NAME` — database name to use

3. **Start the dev server**

   ```bash
   npm run dev
   ```

   This runs **Netlify Dev**, which serves the `public/` site and runs the GraphQL function so the browser can call `/graphql` the same way as in production.

4. **Open the app**

   Use the URL printed in the terminal (commonly `http://localhost:8888`). The catalog and forms need a working MongoDB connection.

### Other scripts

| Command          | Description                               |
| ---------------- | ----------------------------------------- |
| `npm run format` | Format JS/MJS/JSON/Markdown with Prettier |

---

## GraphQL API (summary)

Send **`POST`** requests to **`/graphql`** with header `Content-Type: application/json` and body:

```json
{
  "query": "query { books(page: 1, limit: 10) { total items { _id title isbn } } }",
  "variables": {}
}
```

**Types (concise):**

- **`Author`** — `_id`, `name`, `bio`, `createdAt`
- **`Book`** — `_id`, `title`, `isbn`, `year`, `authorId`, `genre`, `copies`, nested `author`, `createdAt`, `updatedAt`
- **`BooksList`** — `items`, `total`, `skip`, `limit` (returned by the `books` query)

**Queries:**

- `authors(q, skip, take, sortField, sortOrder)` — list authors (string literals in the document must be quoted, e.g. `sortOrder: "asc"`).
- `author(id)` — one author
- `books(...)` — same filtering/sorting/pagination options as the former REST list (`q`, `genre`, `authorId`, `sort`, `order`, `page`, `limit`, `skip`, `take`)
- `book(id)` — one book with author populated

**Mutations:**

- `createAuthor(name, bio)`
- `createBook(...)`, `updateBook(id, ...)`, `deleteBook(id)`

Validation and business rules (duplicate ISBN, missing author, etc.) surface as GraphQL **`errors`** with messages suitable for the UI.

---

## Deploy on Netlify

This project is deployed at **[https://kvpmx-library-graphql.netlify.app/](https://kvpmx-library-graphql.netlify.app/)**.

To deploy your own copy: point the site at this repo (or upload the folder). Configure the same **`MONGO_URI`** and **`DB_NAME`** in the Netlify project **Environment variables**. Build settings match `netlify.toml` (`publish = "public"`, `functions = "functions"`).

---

## Contributors

Commits in this repository (from `git shortlog`):

| Contributor               | Role / notes                                      |
| ------------------------- | ------------------------------------------------- |
| **Maksym Kovpak**         | Development                                       |
| **github-classroom[bot]** | GitHub Classroom starter / assignment scaffolding |
