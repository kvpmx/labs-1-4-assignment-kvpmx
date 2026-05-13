[![Review Assignment Due Date](https://classroom.github.com/assets/deadline-readme-button-22041afd0340ce965d47ae6ef1cefeee28c7c493a6346c4f15d667ab976d596c.svg)](https://classroom.github.com/a/Om1zqYVh)

# Library catalog

A small **library management** demo: browse, filter, paginate, and edit **books** in the browser without full page reloads, backed by **MongoDB** and a **REST API** running as a **Netlify Function** (Express behind `serverless-http`).

**Laboratory theme:** MongoDB, Netlify Functions, and Express wiring static UI to a serverless backend.

**Live site:** [https://kvpmx-library.netlify.app/](https://kvpmx-library.netlify.app/)

---

## What it does

- **Authors** are stored as parent documents; **books** reference an author (`authorId`).
- The **frontend** (`public/`) loads authors into dropdowns, lists books in a sortable/filterable catalog, and supports adding authors, adding books, **inline edits** (modal), and **delete** with confirmation—all via `fetch()` to `/api`.
- **Netlify** serves the static site from `public/` and proxies `/api/*` to the `api` serverless function (see `netlify.toml`).

---

## Tech stack

| Layer      | Details                                                       |
| ---------- | ------------------------------------------------------------- |
| UI         | HTML, Bootstrap 5, vanilla ES modules (`public/app.js`)       |
| API        | Express (CORS, JSON), routes under `/authors` and `/books`    |
| Serverless | Netlify Function `functions/api.mjs` → `serverless-http`      |
| Data       | MongoDB (`mongodb` driver), collections `authors` and `books` |

---

## Project layout

| Path                | Role                                                   |
| ------------------- | ------------------------------------------------------ |
| `public/`           | Static site: `index.html`, `app.js`, styles            |
| `functions/api.mjs` | Netlify handler entrypoint                             |
| `functions/lib/`    | Express app, DB access, author/book services           |
| `netlify.toml`      | Publish dir, functions dir, `/api` → function redirect |
| `.env.example`      | Required environment variable names                    |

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

   This runs **Netlify Dev**, which serves the `public/` site and runs the API function so the browser can call `/api` the same way as in production.

4. **Open the app**

   Use the URL printed in the terminal (commonly `http://localhost:8888`). The catalog and forms need a working MongoDB connection.

### Other scripts

| Command          | Description                               |
| ---------------- | ----------------------------------------- |
| `npm run format` | Format JS/MJS/JSON/Markdown with Prettier |

---

## HTTP API (summary)

Requests from the UI go to **`/api/...`**, which Netlify forwards to the `api` function. Inside the handler, routes are **`/authors`** and **`/books`** (also discoverable via `GET` on the function root).

- **`GET /api/authors`** — List/search authors (`q`, `sortField`, `sortOrder`, `skip`, `take`)
- **`POST /api/authors`** — Create author (JSON body: `name`, optional `bio`)
- **`GET /api/books`** — List books with filters (`q`, `genre`, `authorId`), sort (`sort`, `order`), pagination (`page` + `limit` or `skip` + `take`)
- **`GET /api/books/:id`** — Single book with author populated
- **`POST /api/books`** — Create book
- **`PUT /api/books/:id`** — Update book
- **`DELETE /api/books/:id`** — Delete book

Error responses use JSON with `error.code` / `error.message` where applicable.

---

## Deploy on Netlify

This project is deployed at **[https://kvpmx-library.netlify.app/](https://kvpmx-library.netlify.app/)**.

To deploy your own copy: point the site at this repo (or upload the folder). Configure the same **`MONGO_URI`** and **`DB_NAME`** in the Netlify project **Environment variables**. Build settings match `netlify.toml` (`publish = "public"`, `functions = "functions"`).

---

## Contributors

Commits in this repository (from `git shortlog`):

| Contributor               | Role / notes                                      |
| ------------------------- | ------------------------------------------------- |
| **Maksym Kovpak**         | Development                                       |
| **github-classroom[bot]** | GitHub Classroom starter / assignment scaffolding |
