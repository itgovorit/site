// The site's Worker. Cloudflare serves the built pages (dist/) directly; only
// /api/* requests reach this script (see run_worker_first in wrangler.toml).
//
//   GET  /api/health    database check
//   POST /api/login     { username, password } → session cookie
//   POST /api/logout
//   GET  /api/me        { user, progress } or 401
//   POST /api/progress  { task, type, score?, max?, mistakes?, localHour, localWeekday }

import { clearedSessionCookie, error, json, parseCookies, postProblem, readJson, SESSION_COOKIE, sessionCookie } from "./lib/http.js";
import { createSession, deleteSession, findSession, SESSION_MAX_AGE } from "./lib/session.js";
import { DUMMY_HASH, verifyPassword } from "./lib/password.js";
import { afterFailedLogin, afterSuccessfulLogin, CODE_RE, isLocked, isValidUsername } from "./lib/accounts.js";
import { loadProgress, parseEvent, saveEvent } from "./lib/progress.js";

// The same answer for every failed login: wrong name, wrong code, or locked.
const LOGIN_FAILED = "Неверный логин или код";

async function health({ env }) {
  await env.DB.prepare("SELECT 1").first();
  return json({ ok: true });
}

async function login({ request, env, now }) {
  const body = await readJson(request);
  const username = String(body?.username ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "").trim();
  const user =
    isValidUsername(username) && CODE_RE.test(password)
      ? await env.DB.prepare("SELECT id, username, display_name, password_hash, failed_logins, locked_until FROM users WHERE username = ?")
          .bind(username)
          .first()
      : null;
  // Hash even when there is no such user, so every failure takes as long.
  const matches = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
  if (!user) return error(401, LOGIN_FAILED);
  // A locked username fails even with the right code; the lock is not reset.
  if (isLocked(user, now)) return error(401, LOGIN_FAILED);

  const counters = matches ? afterSuccessfulLogin() : afterFailedLogin(user, now);
  await env.DB.prepare("UPDATE users SET failed_logins = ?, locked_until = ? WHERE id = ?")
    .bind(counters.failed_logins, counters.locked_until, user.id)
    .run();
  if (!matches) return error(401, LOGIN_FAILED);

  const token = await createSession(env.DB, user.id, now);
  return json(
    { user: { username: user.username, displayName: user.display_name || user.username } },
    200,
    { "set-cookie": sessionCookie(token, SESSION_MAX_AGE) },
  );
}

async function logout({ env, token }) {
  await deleteSession(env.DB, token);
  return json({ ok: true }, 200, { "set-cookie": clearedSessionCookie() });
}

async function me({ env, user }) {
  if (!user) return error(401, "Not logged in");
  return json({
    user: { username: user.username, displayName: user.displayName },
    progress: await loadProgress(env.DB, user.id),
  });
}

async function progress({ request, env, user, now }) {
  if (!user) return error(401, "Not logged in");
  const event = parseEvent(await readJson(request));
  if (!event) return error(400, "Bad event");
  return json({ progress: await saveEvent(env.DB, user.id, event, now) });
}

const routes = {
  "GET /api/health": health,
  "POST /api/login": login,
  "POST /api/logout": logout,
  "GET /api/me": me,
  "POST /api/progress": progress,
};

async function handleApi(request, env) {
  const url = new URL(request.url);
  const handler = routes[`${request.method} ${url.pathname}`];
  if (!handler) return error(404, "Not found");
  if (request.method === "POST") {
    const problem = postProblem(request);
    if (problem) return error(403, problem);
  }

  const now = Date.now();
  const token = parseCookies(request.headers.get("cookie"))[SESSION_COOKIE] || null;
  const session = await findSession(env.DB, token, now);
  const response = await handler({ request, env, now, token, user: session?.user ?? null });
  // The session's expiry moved a year ahead; move the cookie's too. Logout
  // has already set its own (clearing) cookie.
  if (session?.renewed && !response.headers.has("set-cookie")) {
    response.headers.append("set-cookie", sessionCookie(token, SESSION_MAX_AGE));
  }
  return response;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
    try {
      return await handleApi(request, env);
    } catch (err) {
      console.error(err);
      return error(500, "Server error");
    }
  },
};
