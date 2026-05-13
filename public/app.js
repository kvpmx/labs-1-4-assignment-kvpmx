const GRAPHQL = "/graphql";

const Q_BOOKS_LIST = `
  query BooksList(
    $q: String
    $genre: String
    $sort: String
    $order: String
    $page: Int
    $limit: Int
  ) {
    books(q: $q, genre: $genre, sort: $sort, order: $order, page: $page, limit: $limit) {
      items {
        _id
        title
        isbn
        year
        authorId
        genre
        copies
        author {
          _id
          name
        }
      }
      total
      skip
      limit
    }
  }
`;

const Q_AUTHORS = `
  query AuthorsForSelect {
    authors(skip: 0, take: 200, sortOrder: "asc", sortField: "name") {
      _id
      name
    }
  }
`;

const Q_BOOK = `
  query GetBook($id: ID!) {
    book(id: $id) {
      _id
      title
      isbn
      year
      authorId
      genre
      copies
      author {
        _id
        name
      }
    }
  }
`;

const M_CREATE_AUTHOR = `
  mutation CreateAuthor($name: String!, $bio: String) {
    createAuthor(name: $name, bio: $bio) {
      _id
      name
    }
  }
`;

const M_CREATE_BOOK = `
  mutation CreateBook(
    $title: String!
    $isbn: String!
    $year: Int!
    $authorId: ID!
    $genre: String
    $copies: Int
  ) {
    createBook(
      title: $title
      isbn: $isbn
      year: $year
      authorId: $authorId
      genre: $genre
      copies: $copies
    ) {
      _id
    }
  }
`;

const M_UPDATE_BOOK = `
  mutation UpdateBook(
    $id: ID!
    $title: String!
    $isbn: String!
    $year: Int!
    $authorId: ID!
    $genre: String
    $copies: Int
  ) {
    updateBook(
      id: $id
      title: $title
      isbn: $isbn
      year: $year
      authorId: $authorId
      genre: $genre
      copies: $copies
    ) {
      _id
    }
  }
`;

const M_DELETE_BOOK = `
  mutation DeleteBook($id: ID!) {
    deleteBook(id: $id)
  }
`;

let lastList = {
  items: [],
  total: 0,
  skip: 0,
  limit: 10,
};

let editModal = null;
let deleteModal = null;

let pendingDeleteId = null;

function $(sel) {
  return document.querySelector(sel);
}

function getBootstrap() {
  return globalThis.bootstrap;
}

function showToast(message, isError = false) {
  const B = getBootstrap();
  const body = document.getElementById("toastBody");
  const el = document.getElementById("liveToast");
  if (!body || !el || !B) {
    if (message) console[isError ? "error" : "log"](message);
    return;
  }
  body.textContent = message;
  el.classList.remove("text-bg-success", "text-bg-danger");
  el.classList.add(isError ? "text-bg-danger" : "text-bg-success");
  const closeBtn = el.querySelector(".btn-close");
  if (closeBtn) {
    closeBtn.classList.toggle("btn-close-white", true);
  }
  B.Toast.getOrCreateInstance(el, { delay: 4200 }).show();
}

function setCatalogLoading(on) {
  const el = document.getElementById("catalog-loading");
  const wrap = document.getElementById("catalog-table-wrap");
  if (!el) return;
  el.classList.toggle("d-none", !on);
  el.classList.toggle("d-flex", on);
  wrap?.classList.toggle("opacity-50", on);
  wrap?.setAttribute("aria-busy", on ? "true" : "false");
}

function setButtonLoading(btn, loading, labelIdle) {
  if (!btn) return;
  if (loading) {
    if (!btn.dataset.idleLabel) {
      btn.dataset.idleLabel = btn.textContent.trim();
    }
    btn.disabled = true;
    btn.innerHTML =
      '<span class="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true"></span>Please wait';
  } else {
    btn.disabled = false;
    btn.textContent = labelIdle || btn.dataset.idleLabel || "Submit";
  }
}

function debounce(fn, ms) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...args), ms);
  };
}

function buildBooksVariables() {
  const q = $("#filter-q")?.value?.trim() || "";
  const genre = $("#filter-genre")?.value?.trim() || "";
  const sort = $("#filter-sort")?.value || "title";
  const order = $("#filter-order")?.value || "asc";
  const limit = Math.min(
    100,
    Math.max(1, parseInt($("#filter-limit")?.value || "10", 10) || 10),
  );
  const page = Math.max(1, parseInt($("#filter-page")?.value || "1", 10) || 1);
  return {
    q: q || null,
    genre: genre || null,
    sort,
    order,
    page,
    limit,
  };
}

async function graphqlRequest(query, variables = {}) {
  const response = await fetch(GRAPHQL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ query, variables }),
  });
  const text = await response.text();
  let payload = null;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = { raw: text };
    }
  }
  if (payload?.errors?.length) {
    const msg = payload.errors[0]?.message || "GraphQL error";
    const err = new Error(msg);
    err.body = payload;
    throw err;
  }
  if (!response.ok) {
    const msg =
      payload?.error?.message ||
      payload?.errors?.[0]?.message ||
      `HTTP ${response.status}`;
    const err = new Error(msg);
    err.status = response.status;
    err.body = payload;
    throw err;
  }
  if (payload?.data === undefined || payload?.data === null) {
    const err = new Error("Empty GraphQL response");
    err.body = payload;
    throw err;
  }
  return payload.data;
}

function authorLabel(a) {
  if (!a) return "—";
  return a.name || String(a._id || "");
}

function renderCatalog(data) {
  lastList = {
    items: data.items || [],
    total: data.total ?? 0,
    skip: data.skip ?? 0,
    limit: data.limit ?? 10,
  };

  const tbody = $("#catalog-body");
  const meta = $("#catalog-meta");
  if (!tbody) return;

  const { total, skip, limit } = lastList;
  const pages = limit > 0 ? Math.max(1, Math.ceil(total / limit)) : 1;
  const currentPage = limit > 0 ? Math.floor(skip / limit) + 1 : 1;
  if (meta) {
    meta.textContent = `${total} book(s) · page ${currentPage} of ${pages}`;
  }

  const pagerLabel = $("#pager-label");
  if (pagerLabel) {
    pagerLabel.textContent =
      total === 0
        ? ""
        : `Rows ${skip + 1}–${Math.min(skip + limit, total)} of ${total}`;
  }

  const btnPrev = $("#btn-prev");
  const btnNext = $("#btn-next");
  if (btnPrev) btnPrev.disabled = currentPage <= 1;
  if (btnNext) btnNext.disabled = currentPage >= pages;

  if (!lastList.items.length) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-secondary text-center py-4">No books match these filters.</td></tr>`;
    return;
  }

  tbody.innerHTML = lastList.items
    .map((book) => {
      const id = book._id;
      const idStr = typeof id === "string" ? id : id?.toString?.() || "";
      const title = escapeHtml(book.title);
      return `<tr data-id="${escapeAttr(idStr)}">
        <td>${title}</td>
        <td><code class="small">${escapeHtml(book.isbn)}</code></td>
        <td>${escapeHtml(String(book.year ?? ""))}</td>
        <td>${escapeHtml(authorLabel(book.author))}</td>
        <td>${escapeHtml(book.genre || "")}</td>
        <td>${escapeHtml(String(book.copies ?? ""))}</td>
        <td class="text-end text-nowrap">
          <button type="button" class="btn btn-sm btn-outline-primary me-1" data-action="edit">Edit</button>
          <button type="button" class="btn btn-sm btn-outline-danger" data-action="delete">Delete</button>
        </td>
      </tr>`;
    })
    .join("");
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function escapeAttr(s) {
  return escapeHtml(s).replace(/'/g, "&#39;");
}

async function loadBooks() {
  const variables = buildBooksVariables();
  setCatalogLoading(true);
  try {
    const data = await graphqlRequest(Q_BOOKS_LIST, variables);
    renderCatalog(data.books);
  } catch (e) {
    console.error(e.message);
    showToast(e.message, true);
    const tbody = $("#catalog-body");
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-danger text-center py-3">Could not load books.</td></tr>`;
    }
  } finally {
    setCatalogLoading(false);
  }
}

async function loadAuthorsIntoSelects() {
  const data = await graphqlRequest(Q_AUTHORS);
  const items = data.authors || [];
  const opts = items
    .map((a) => {
      const id = typeof a._id === "string" ? a._id : a._id?.toString?.();
      return `<option value="${escapeAttr(id)}">${escapeHtml(a.name)}</option>`;
    })
    .join("");
  const sel = $("#select-author");
  const editSel = $("#edit-authorId");
  const base = '<option value="">Choose author…</option>';
  if (sel) sel.innerHTML = base + opts;
  if (editSel) editSel.innerHTML = base + opts;
}

function openEditModal(book) {
  const id = typeof book._id === "string" ? book._id : book._id?.toString?.();
  $("#edit-id").value = id || "";
  $("#edit-title").value = book.title || "";
  $("#edit-isbn").value = book.isbn || "";
  $("#edit-year").value = String(book.year ?? "");
  const aid =
    book.authorId || book.author?._id || (book.author && book.author._id);
  const aidStr = typeof aid === "string" ? aid : aid?.toString?.() || "";
  $("#edit-authorId").value = aidStr;
  $("#edit-genre").value = book.genre || "";
  $("#edit-copies").value = String(book.copies ?? 1);
  const form = $("#form-edit");
  form?.classList.remove("was-validated");
  editModal?.show();
}

function openDeleteModal(id, title) {
  pendingDeleteId = id;
  const body = $("#deleteModalBody");
  if (body) {
    body.textContent = `Remove “${title}”? This cannot be undone.`;
  }
  deleteModal?.show();
}

const debouncedFilterReload = debounce(() => {
  const page = $("#filter-page");
  if (page) page.value = "1";
  loadBooks();
}, 450);

function wireFilters() {
  $("#btn-apply-filters")?.addEventListener("click", () => {
    $("#filter-page").value = "1";
    loadBooks();
  });
  $("#btn-reset-filters")?.addEventListener("click", () => {
    const q = $("#filter-q");
    const g = $("#filter-genre");
    const sort = $("#filter-sort");
    const order = $("#filter-order");
    const limit = $("#filter-limit");
    const page = $("#filter-page");
    if (q) q.value = "";
    if (g) g.value = "";
    if (sort) sort.value = "title";
    if (order) order.value = "asc";
    if (limit) limit.value = "10";
    if (page) page.value = "1";
    loadBooks();
    showToast("Filters reset.");
  });

  $("#filter-q")?.addEventListener("input", debouncedFilterReload);
  $("#filter-genre")?.addEventListener("input", debouncedFilterReload);
  $("#filter-sort")?.addEventListener("change", () => {
    $("#filter-page").value = "1";
    loadBooks();
  });
  $("#filter-order")?.addEventListener("change", () => {
    $("#filter-page").value = "1";
    loadBooks();
  });
  $("#filter-limit")?.addEventListener("change", () => {
    $("#filter-page").value = "1";
    loadBooks();
  });
}

$("#btn-prev")?.addEventListener("click", () => {
  const p = Math.max(1, parseInt($("#filter-page").value || "1", 10) - 1);
  $("#filter-page").value = String(p);
  loadBooks();
});

$("#btn-next")?.addEventListener("click", () => {
  const p = parseInt($("#filter-page").value || "1", 10) + 1;
  $("#filter-page").value = String(p);
  loadBooks();
});

$("#catalog-body")?.addEventListener("click", async (ev) => {
  const btn = ev.target.closest("button[data-action]");
  if (!btn) return;
  const tr = btn.closest("tr[data-id]");
  const id = tr?.dataset?.id;
  if (!id) return;
  const title = tr?.querySelector("td")?.textContent?.trim() || "this book";

  if (btn.dataset.action === "delete") {
    openDeleteModal(id, title);
  }
  if (btn.dataset.action === "edit") {
    try {
      const data = await graphqlRequest(Q_BOOK, { id });
      const book = data.book;
      if (!book) {
        throw new Error("Book not found");
      }
      openEditModal(book);
    } catch (e) {
      console.error(e.message);
      showToast(e.message, true);
    }
  }
});

$("#form-author")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  if (!form.checkValidity()) {
    form.classList.add("was-validated");
    return;
  }
  const fd = new FormData(form);
  const body = {
    name: String(fd.get("name") || "").trim(),
    bio: String(fd.get("bio") || "").trim(),
  };
  const btn = $("#btn-author-submit");
  setButtonLoading(btn, true);
  try {
    await graphqlRequest(M_CREATE_AUTHOR, {
      name: body.name,
      bio: body.bio || null,
    });
    form.reset();
    form.classList.remove("was-validated");
    showToast("Author added.");
    await loadAuthorsIntoSelects();
  } catch (e) {
    console.error(e.message);
    showToast(e.message, true);
  } finally {
    setButtonLoading(btn, false, "Save author");
  }
});

$("#form-book")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  if (!form.checkValidity()) {
    form.classList.add("was-validated");
    return;
  }
  const fd = new FormData(form);
  const body = {
    title: String(fd.get("title") || "").trim(),
    isbn: String(fd.get("isbn") || "").trim(),
    year: Number(fd.get("year")),
    authorId: String(fd.get("authorId") || "").trim(),
    genre: String(fd.get("genre") || "").trim(),
    copies: Number(fd.get("copies")),
  };
  const btn = $("#btn-book-submit");
  setButtonLoading(btn, true);
  try {
    await graphqlRequest(M_CREATE_BOOK, {
      title: body.title,
      isbn: body.isbn,
      year: body.year,
      authorId: body.authorId,
      genre: body.genre || null,
      copies: Number.isFinite(body.copies) ? body.copies : null,
    });
    form.reset();
    form.classList.remove("was-validated");
    $("#select-author").value = "";
    showToast("Book added.");
    $("#filter-page").value = "1";
    await loadBooks();
  } catch (e) {
    console.error(e.message);
    showToast(e.message, true);
  } finally {
    setButtonLoading(btn, false, "Add book");
  }
});

$("#form-edit")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  if (!form.checkValidity()) {
    form.classList.add("was-validated");
    return;
  }
  const fd = new FormData(form);
  const id = String(fd.get("id") || "").trim();
  const body = {
    title: String(fd.get("title") || "").trim(),
    isbn: String(fd.get("isbn") || "").trim(),
    year: Number(fd.get("year")),
    authorId: String(fd.get("authorId") || "").trim(),
    genre: String(fd.get("genre") || "").trim(),
    copies: Number(fd.get("copies")),
  };
  const btn = $("#btn-edit-submit");
  setButtonLoading(btn, true);
  try {
    await graphqlRequest(M_UPDATE_BOOK, {
      id,
      title: body.title,
      isbn: body.isbn,
      year: body.year,
      authorId: body.authorId,
      genre: body.genre || null,
      copies: Number.isFinite(body.copies) ? body.copies : null,
    });
    form.classList.remove("was-validated");
    editModal?.hide();
    showToast("Book updated.");
    await loadBooks();
  } catch (e) {
    console.error(e.message);
    showToast(e.message, true);
  } finally {
    setButtonLoading(btn, false, "Save changes");
  }
});

$("#deleteModalConfirm")?.addEventListener("click", async () => {
  if (!pendingDeleteId) return;
  const id = pendingDeleteId;
  try {
    await graphqlRequest(M_DELETE_BOOK, { id });
    deleteModal?.hide();
    pendingDeleteId = null;
    showToast("Book removed.");
    await loadBooks();
  } catch (e) {
    console.error(e.message);
    showToast(e.message, true);
  }
});

async function init() {
  const B = getBootstrap();
  const editEl = document.getElementById("editModal");
  const delEl = document.getElementById("deleteModal");
  if (B && editEl) editModal = new B.Modal(editEl);
  if (B && delEl) deleteModal = new B.Modal(delEl);

  wireFilters();

  try {
    await loadAuthorsIntoSelects();
  } catch (e) {
    console.error(e.message);
    showToast(`Authors: ${e.message}`, true);
  }

  $("#filter-page").value = "1";
  await loadBooks();
}

init();
