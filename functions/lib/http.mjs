export function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
  };
}

export function jsonResponse(statusCode, body, extraHeaders = {}) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(),
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

export function errorResponse(statusCode, code, message, details) {
  const err = { code, message };
  if (details !== undefined) err.details = details;
  return jsonResponse(statusCode, { error: err });
}

/** Netlify-style handler helpers (standalone functions). */
export function lambdaCorsPreflightResponse() {
  return {
    statusCode: 200,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(),
    },
    body: "",
  };
}

export function lambdaJsonResponse(statusCode, bodyObj) {
  return {
    statusCode,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...corsHeaders(),
    },
    body: JSON.stringify(bodyObj),
  };
}

/** Express helpers */
export function sendError(res, status, code, message, details) {
  const err = { code, message };
  if (details !== undefined) err.details = details;
  return res.status(status).json({ error: err });
}

export function mapServiceError(res, err) {
  if (!err) {
    return sendError(res, 500, "INTERNAL_ERROR", "Unexpected error");
  }
  if (err.code === "VALIDATION_ERROR") {
    const msg =
      err.message ||
      (err.details && err.details.length
        ? err.details.map((d) => d.message).join("; ")
        : "Validation failed");
    return sendError(res, 400, err.code, msg, err.details);
  }
  if (err.code === "AUTHOR_NOT_FOUND") {
    return sendError(res, 400, err.code, err.message);
  }
  if (err.code === "DUPLICATE_ISBN") {
    return sendError(res, 409, err.code, err.message);
  }
  return sendError(
    res,
    500,
    "INTERNAL_ERROR",
    err.message || "Unexpected error",
  );
}
