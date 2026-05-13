# Library catalog (JWT)

A small **library management** demo: browse, filter, paginate, and edit **books** in the browser without full page reloads, backed by **MongoDB** and **Netlify Functions**. The REST API uses **Express** behind `serverless-http`, with **JWT-based authentication** (Lab 3): users **register** (passwords hashed with bcrypt) and **log in** to receive a token; all catalog and mutation endpoints require a valid **Bearer** token.

**Laboratory theme:** MongoDB, Netlify Functions, Express, and JWT auth wiring a static UI to a serverless backend.

**Live site:** [https://kvpmx-library-jwt.netlify.app/](https://kvpmx-library-jwt.netlify.app/)

---

## What it does

- **Authors** are stored as parent documents; **books** reference an author (`authorId`).
- **Users** are stored in a MongoDB **`users`** collection with **`passwordHash`** only (never plaintext passwords). **`POST /api/register`** creates an account and returns a JWT; **`POST /api/login`** verifies credentials against the database and returns a JWT.
- The **frontend** (`public/`) shows a **sign-in gate** until the user registers or logs in. After authentication, it loads authors into dropdowns, lists books in a sortable/filterable catalog, and supports adding authors and books, **inline edits** (modal), and **delete** with confirmation. API calls include an `Authorization: Bearer …` header (JWT stored in **`sessionStorage`**).
- **Netlify** serves the static site from `public/` and routes **`/api/login`** and **`/api/register`** to dedicated functions; all other **`/api/*`** paths go to the main **`api`** function (`netlify.toml`).

The UI uses **Bootstrap 5** with a custom **green** theme in [`public/styles.css`](public/styles.css).

---

## Tech stack

| Layer      | Details                                                                        |
| ---------- | ------------------------------------------------------------------------------ |
| UI         | HTML, Bootstrap 5, vanilla JS (`public/app.js`)                                |
| API        | Express (CORS, JSON), routes under `/`, `/authors`, `/books`                   |
| Auth       | `jsonwebtoken`, `bcryptjs`, shared helpers in `functions/lib/`                 |
| Serverless | `functions/api.mjs` (Express), `functions/login.mjs`, `functions/register.mjs` |
| Data       | MongoDB (`mongodb` driver): `users`, `authors`, `books`                        |

---

## Project layout

| Path                     | Role                                                                        |
| ------------------------ | --------------------------------------------------------------------------- |
| `public/`                | Static site: `index.html`, `app.js`, `styles.css`                           |
| `functions/api.mjs`      | Netlify handler → Express app                                               |
| `functions/login.mjs`    | `POST` login, issues JWT                                                    |
| `functions/register.mjs` | `POST` register, bcrypt hash + insert user + JWT                            |
| `functions/lib/`         | Express app, DB, JWT helpers, user service, author/book services            |
| `netlify.toml`           | Publish dir, functions, redirects for `/api`, `/api/login`, `/api/register` |
| `.env.example`           | Required environment variable names                                         |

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
   - `DB_NAME` — database name
   - `JWT_SECRET` — long random secret used to sign and verify JWTs (do not commit real values)

3. **Start the dev server**

   ```bash
   npm run dev
   ```

   This runs **Netlify Dev**, which serves `public/` and runs all functions so the browser can call `/api`, `/api/login`, and `/api/register` like in production.

4. **Open the app**

   Use the URL printed in the terminal (often `http://localhost:8888`). Register a user or sign in, then use the catalog. MongoDB must be reachable.

### Other scripts

| Command          | Description                               |
| ---------------- | ----------------------------------------- |
| `npm run format` | Format JS/MJS/JSON/Markdown with Prettier |

---

## Authentication and API

### Obtaining a token

- **`POST /api/register`** — JSON body: `{ "username", "password" }`. Creates a user (minimum password length enforced server-side), returns **`201`** with `{ "token" }`.
- **`POST /api/login`** — Same body. Validates against stored bcrypt hash; returns **`200`** with `{ "token" }` or **`401`** for invalid credentials.

These endpoints do **not** require a Bearer token. All other API routes below require:

```http
Authorization: Bearer <your-jwt>
```

JWTs expire after **1 hour** (server configuration).

### Protected REST API (`/api/...` → Express)

Inside the `api` function, paths are normalized to **`/`**, **`/authors`**, **`/books`**, etc. Every listed method requires a valid JWT unless noted.

- **`GET /api/`** — API metadata (requires Bearer)
- **`GET /api/authors`** — List/search authors (`q`, `sortField`, `sortOrder`, `skip`, `take`)
- **`POST /api/authors`** — Create author (JSON: `name`, optional `bio`)
- **`GET /api/books`** — List books with filters (`q`, `genre`, `authorId`), sort (`sort`, `order`), pagination (`page` + `limit` or `skip` + `take`)
- **`GET /api/books/:id`** — Single book with author populated
- **`POST /api/books`** — Create book
- **`PUT /api/books/:id`** — Update book
- **`DELETE /api/books/:id`** — Delete book

Error responses use JSON with `error.code` / `error.message` where applicable. Missing or invalid tokens typically yield **`401`** (no token) or **`403`** (invalid/expired token).

---

## Deploy on Netlify

This project is deployed at **[https://kvpmx-library-jwt.netlify.app/](https://kvpmx-library-jwt.netlify.app/)**.

Configure **Site configuration → Environment variables**:

- `MONGO_URI`
- `DB_NAME`
- `JWT_SECRET`

Build settings follow `netlify.toml` (`publish = "public"`, `functions = "functions"`). Ensure redirects for `/api/login` and `/api/register` stay **above** the catch-all `/api/*` rule so auth functions are reachable.

---

## Contributors

Commits in this repository (from `git shortlog`):

| Contributor               | Role / notes                                      |
| ------------------------- | ------------------------------------------------- |
| **Maksym Kovpak**         | Development                                       |
| **github-classroom[bot]** | GitHub Classroom starter / assignment scaffolding |
