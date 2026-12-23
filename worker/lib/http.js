// Small helpers for JSON responses, cookies and request checks.

export function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      // Answers are per user; nothing in between may keep a copy.
      "cache-control": "no-store",
      ...headers,
    },
  });
}

export const error = (status, message, headers) => json({ error: message }, status, headers);

// Reads the JSON body, or returns null when it is missing or broken.
export async function readJson(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

// --- Request checks ---------------------------------------------------------
//
// A POST must come from a page on this site (Origin equals the request's own
// origin) and carry JSON. A form on another site cannot send JSON without the
// browser asking first, and the Origin check stops the rest.

export function postProblem(request) {
  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) return "Bad origin";
  const type = request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().startsWith("application/json")) return "Expected JSON";
  return null;
}

// --- Cookies ----------------------------------------------------------------

export const SESSION_COOKIE = "sid";

export function parseCookies(header) {
  const cookies = {};
  for (const part of String(header ?? "").split(";")) {
    const at = part.indexOf("=");
    if (at < 0) continue;
    const name = part.slice(0, at).trim();
    if (name && !(name in cookies)) cookies[name] = part.slice(at + 1).trim();
  }
  return cookies;
}

// Secure cookies also work on http://localhost, which browsers treat as a
// secure origin (Chrome and Firefox; use one of them for local dev).
export function sessionCookie(token, maxAgeSeconds) {
  return `${SESSION_COOKIE}=${token}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}`;
}

export const clearedSessionCookie = () => sessionCookie("", 0);
