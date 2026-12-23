// Rules for usernames, codes and the login lockout. Pure functions, shared by
// the login endpoint and the CLI script (scripts/user.js).

export const USERNAME_RE = /^[a-z0-9_-]{3,32}$/;
export const CODE_RE = /^\d{6}$/;

export const isValidUsername = (name) => typeof name === "string" && USERNAME_RE.test(name);

// A 6-digit code, leading zeros included ("048213"). `randomInt` is
// crypto.randomInt in Node; passed in so tests can pin it.
export function generateCode(randomInt) {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

// --- Lockout ----------------------------------------------------------------
//
// Ten wrong codes in a row lock that username for 15 minutes. With a million
// possible codes, that keeps a guesser busy for years, while someone who
// mistypes a few times never notices.

export const MAX_FAILED_LOGINS = 10;
export const LOCK_MS = 15 * 60 * 1000;

export const isLocked = (user, now) => user.locked_until != null && user.locked_until > now;

// The new failed_logins / locked_until after one more wrong code.
export function afterFailedLogin(user, now) {
  const failed = (user.failed_logins ?? 0) + 1;
  if (failed >= MAX_FAILED_LOGINS) return { failed_logins: 0, locked_until: now + LOCK_MS };
  return { failed_logins: failed, locked_until: null };
}

export const afterSuccessfulLogin = () => ({ failed_logins: 0, locked_until: null });
