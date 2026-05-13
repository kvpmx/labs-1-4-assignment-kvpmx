const API = "/api";
const TOKEN_KEY = "library_jwt";

let lastList = {
  items: [],
  total: 0,
  skip: 0,
  limit: 10,
};

let editModal = null;
let deleteModal = null;
let authModal = null;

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

function getStoredToken() {
  try {
    return sessionStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function setStoredToken(token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY, token);
    else sessionStorage.removeItem(TOKEN_KEY);
  } catch {
    //
  }
  updateAuthUi();
}

/** JWT payload decoded for navbar display only; server verifies tokens. */
function decodeJwtPayload(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const part = token.split(".")[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64 + "===".slice((base64.length + 3) % 4);
    return JSON.parse(atob(padded));
  } catch {
    return null;
  }
}

function updateAuthUi() {
  const token = getStoredToken();
  const label = $("#auth-label");
  const btnLogout = $("#btn-logout");
  const btnLogin = $("#btn-open-login");
  const btnReg = $("#btn-open-register");
  const payload = token ? decodeJwtPayload(token) : null;
  const username =
    payload && typeof payload.username === "string" ? payload.username : null;

  if (username && isAuthenticated()) {
    label?.classList.remove("d-none");
    if (label) label.textContent = `Signed in · ${username}`;
    btnLogout?.classList.remove("d-none");
    btnLogin?.classList.add("d-none");
    btnReg?.classList.add("d-none");
  } else {
    label?.classList.add("d-none");
    btnLogout?.classList.add("d-none");
    btnLogin?.classList.remove("d-none");
    btnReg?.classList.remove("d-none");
  }
  refreshLibraryAccess();
}

function isAuthenticated() {
  const token = getStoredToken();
  if (!token || String(token).trim() === "") return false;
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.username !== "string") return false;
  if (typeof payload.exp === "number") {
    if (payload.exp * 1000 < Date.now()) {
      try {
        sessionStorage.removeItem(TOKEN_KEY);
      } catch {
        //
      }
      return false;
    }
  }
  return true;
}

function refreshLibraryAccess() {
  const gate = document.getElementById("library-gate");
  const app = document.getElementById("library-app");
  const auth = isAuthenticated();
  if (gate) gate.classList.toggle("d-none", auth);
  if (app) app.classList.toggle("d-none", !auth);
}

function resetAuthorSelects() {
  const base = '<option value="">Choose author…</option>';
  const sel = $("#select-author");
  const editSel = $("#edit-authorId");
  if (sel) sel.innerHTML = base;
  if (editSel) editSel.innerHTML = base;
}

function openAuthModal(tab) {
  const B = getBootstrap();
  const el = document.getElementById("authModal");
  if (!B || !el) return;
  authModal = B.Modal.getOrCreateInstance(el);
  authModal.show();
  const loginTab = document.getElementById("auth-tab-login");
  const regTab = document.getElementById("auth-tab-register");
  if (tab === "register" && regTab) {
    B.Tab.getOrCreateInstance(regTab).show();
  } else if (loginTab) {
    B.Tab.getOrCreateInstance(loginTab).show();
  }
}

function buildBooksQuery() {
  const q = $("#filter-q")?.value?.trim() || "";
  const genre = $("#filter-genre")?.value?.trim() || "";
  const sort = $("#filter-sort")?.value || "title";
  const order = $("#filter-order")?.value || "asc";
  const limit = Math.min(
    100,
    Math.max(1, parseInt($("#filter-limit")?.value || "10", 10) || 10),
  );
  const page = Math.max(1, parseInt($("#filter-page")?.value || "1", 10) || 1);
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (genre) params.set("genre", genre);
  params.set("sort", sort);
  params.set("order", order);
  params.set("limit", String(limit));
  params.set("page", String(page));
  return { params, page, limit };
}

async function fetchJson(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (options.body != null && headers["Content-Type"] == null) {
    headers["Content-Type"] = "application/json";
  }
  const token = getStoredToken();
  if (token != null && token !== "" && headers.Authorization == null) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(url, { ...options, headers });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }
  if (!response.ok) {
    const u = String(url);
    if (
      token &&
      (response.status === 401 || response.status === 403) &&
      !u.includes("/login") &&
      !u.includes("/register")
    ) {
      setStoredToken(null);
    }
    const msg =
      data?.error?.message ||
      data?.error?.code ||
      (typeof data?.error === "string" ? data.error : null) ||
      (typeof data?.raw === "string" ? data.raw : null) ||
      `HTTP ${response.status}`;
    const err = new Error(msg);
    err.status = response.status;
    err.body = data;
    throw err;
  }
  return data;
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
  if (!isAuthenticated()) {
    const tbody = $("#catalog-body");
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="7" class="text-secondary text-center py-4">Sign in to load books.</td></tr>`;
    }
    setCatalogLoading(false);
    return;
  }
  const { params } = buildBooksQuery();
  const url = `${API}/books?${params.toString()}`;
  setCatalogLoading(true);
  try {
    const json = await fetchJson(url);
    renderCatalog(json);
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
  if (!isAuthenticated()) {
    resetAuthorSelects();
    return;
  }
  const url = `${API}/authors?take=200&sortOrder=asc`;
  const json = await fetchJson(url);
  const items = json.items || [];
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

async function loadCatalogData() {
  try {
    await loadAuthorsIntoSelects();
  } catch (e) {
    console.error(e.message);
    showToast(`Authors: ${e.message}`, true);
  }
  const page = $("#filter-page");
  if (page) page.value = "1";
  await loadBooks();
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
      const book = await fetchJson(`${API}/books/${encodeURIComponent(id)}`);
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
    await fetchJson(`${API}/authors`, {
      method: "POST",
      body: JSON.stringify(body),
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
    await fetchJson(`${API}/books`, {
      method: "POST",
      body: JSON.stringify(body),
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
    await fetchJson(`${API}/books/${encodeURIComponent(id)}`, {
      method: "PUT",
      body: JSON.stringify(body),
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
    await fetchJson(`${API}/books/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    deleteModal?.hide();
    pendingDeleteId = null;
    showToast("Book removed.");
    await loadBooks();
  } catch (e) {
    console.error(e.message);
    showToast(e.message, true);
  }
});

$("#btn-open-login")?.addEventListener("click", () => openAuthModal("login"));
$("#btn-open-register")?.addEventListener("click", () =>
  openAuthModal("register"),
);
$("#gate-btn-login")?.addEventListener("click", () => openAuthModal("login"));
$("#gate-btn-register")?.addEventListener("click", () =>
  openAuthModal("register"),
);
$("#btn-logout")?.addEventListener("click", () => {
  setStoredToken(null);
  resetAuthorSelects();
  const tbody = $("#catalog-body");
  if (tbody) {
    tbody.innerHTML = `<tr><td colspan="7" class="text-secondary text-center py-4">Sign in to load books.</td></tr>`;
  }
  showToast("Signed out.");
});

$("#form-login")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  if (!form.checkValidity()) {
    form.classList.add("was-validated");
    return;
  }
  const fd = new FormData(form);
  const body = {
    username: String(fd.get("username") || "").trim(),
    password: String(fd.get("password") || ""),
  };
  const btn = $("#btn-login-submit");
  setButtonLoading(btn, true);
  try {
    const data = await fetchJson(`${API}/login`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (data?.token) {
      setStoredToken(data.token);
      form.reset();
      form.classList.remove("was-validated");
      authModal?.hide();
      showToast("Signed in.");
      await loadCatalogData();
    }
  } catch (e) {
    showToast(e.message, true);
  } finally {
    setButtonLoading(btn, false, "Sign in");
  }
});

$("#form-register")?.addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const form = ev.target;
  if (!form.checkValidity()) {
    form.classList.add("was-validated");
    return;
  }
  const fd = new FormData(form);
  const body = {
    username: String(fd.get("username") || "").trim(),
    password: String(fd.get("password") || ""),
  };
  const btn = $("#btn-register-submit");
  setButtonLoading(btn, true);
  try {
    const data = await fetchJson(`${API}/register`, {
      method: "POST",
      body: JSON.stringify(body),
    });
    if (data?.token) {
      setStoredToken(data.token);
      form.reset();
      form.classList.remove("was-validated");
      authModal?.hide();
      showToast("Account created. You are signed in.");
      await loadCatalogData();
    }
  } catch (e) {
    showToast(e.message, true);
  } finally {
    setButtonLoading(btn, false, "Create account");
  }
});

async function init() {
  const B = getBootstrap();
  const editEl = document.getElementById("editModal");
  const delEl = document.getElementById("deleteModal");
  const authEl = document.getElementById("authModal");
  if (B && editEl) editModal = new B.Modal(editEl);
  if (B && delEl) deleteModal = new B.Modal(delEl);
  if (B && authEl) authModal = B.Modal.getOrCreateInstance(authEl);

  updateAuthUi();

  wireFilters();

  if (!isAuthenticated()) {
    return;
  }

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
