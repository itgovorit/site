// Sessions: a random token in the cookie, its SHA-256 in the database.
// A session lasts a year from its last use.

import { toBase64 } from "./password.js";

export const DAY_MS = 24 * 60 * 60 * 1000;
export const SESSION_MS = 365 * DAY_MS;
export const SESSION_MAX_AGE = SESSION_MS / 1000; // seconds, for the cookie

export function newToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  // base64url: safe in a cookie without quoting.
  return toBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export async function hashToken(token) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export const isExpired = (expiresAt, now) => expiresAt <= now;

// The new expiry when a session is used, or null when it is fresh enough.
// Pushed forward at most once a day, so most requests do not write.
export function slidExpiry(expiresAt, now) {
  const renewed = now + SESSION_MS;
  return renewed - expiresAt >= DAY_MS ? renewed : null;
}

export async function createSession(db, userId, now) {
  const token = newToken();
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)")
    .bind(await hashToken(token), userId, now + SESSION_MS)
    .run();
  return token;
}

// The logged-in user for a cookie token, or null. `renewed` says the expiry
// moved, so the caller should send the cookie again with a fresh Max-Age.
export async function findSession(db, token, now) {
  if (!token) return null;
  const tokenHash = await hashToken(token);
  const row = await db
    .prepare(
      `SELECT s.expires_at, u.id, u.username, u.display_name
       FROM sessions s JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ?`,
    )
    .bind(tokenHash)
    .first();
  if (!row) return null;
  if (isExpired(row.expires_at, now)) {
    await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(tokenHash).run();
    return null;
  }
  const next = slidExpiry(row.expires_at, now);
  if (next) {
    await db.prepare("UPDATE sessions SET expires_at = ? WHERE token_hash = ?").bind(next, tokenHash).run();
  }
  return {
    user: { id: row.id, username: row.username, displayName: row.display_name || row.username },
    renewed: Boolean(next),
  };
}

export async function deleteSession(db, token) {
  if (!token) return;
  await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await hashToken(token)).run();
}
