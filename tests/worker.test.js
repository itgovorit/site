import { describe, expect, it } from "vitest";
import { DUMMY_HASH, hashPassword, ITERATIONS, parseHash, verifyPassword } from "../worker/lib/password.js";
import {
  afterFailedLogin,
  afterSuccessfulLogin,
  generateCode,
  isLocked,
  isValidUsername,
  LOCK_MS,
  MAX_FAILED_LOGINS,
} from "../worker/lib/accounts.js";
import { clearedSessionCookie, parseCookies, postProblem, sessionCookie } from "../worker/lib/http.js";
import { DAY_MS, hashToken, isExpired, newToken, SESSION_MAX_AGE, SESSION_MS, slidExpiry } from "../worker/lib/session.js";
import { addSql, resetSql, sqlString } from "../scripts/user.js";

describe("password", () => {
  it("verifies the right code and rejects a wrong one", async () => {
    const stored = await hashPassword("048213");
    expect(await verifyPassword("048213", stored)).toBe(true);
    expect(await verifyPassword("048214", stored)).toBe(false);
    expect(await verifyPassword("48213", stored)).toBe(false);
  });

  it("stores iterations, a 16-byte salt and a 32-byte hash", async () => {
    const stored = await hashPassword("123456");
    expect(stored).toMatch(/^pbkdf2\$\d+\$[A-Za-z0-9+/=]+\$[A-Za-z0-9+/=]+$/);
    const parsed = parseHash(stored);
    expect(parsed.iterations).toBe(ITERATIONS);
    expect(parsed.salt).toHaveLength(16);
    expect(parsed.hash).toHaveLength(32);
  });

  it("salts every hash differently", async () => {
    expect(await hashPassword("123456")).not.toBe(await hashPassword("123456"));
  });

  it("rejects malformed hashes instead of throwing", async () => {
    for (const bad of ["", "plain", "pbkdf2$abc$x$y", "sha1$1000$AA==$AA==", "pbkdf2$999999$AA==$AA=="]) {
      expect(parseHash(bad)).toBeNull();
      expect(await verifyPassword("123456", bad)).toBe(false);
    }
  });

  it("has a well-formed dummy hash that matches nothing", async () => {
    expect(parseHash(DUMMY_HASH)).not.toBeNull();
    expect(await verifyPassword("000000", DUMMY_HASH)).toBe(false);
  });
});

describe("accounts", () => {
  it("generates 6 digits, keeping leading zeros", () => {
    expect(generateCode(() => 42)).toBe("000042");
    expect(generateCode(() => 999_999)).toBe("999999");
    for (let i = 0; i < 200; i++) {
      expect(generateCode((min, max) => min + Math.floor(Math.random() * (max - min)))).toMatch(/^\d{6}$/);
    }
  });

  it("validates usernames", () => {
    for (const ok of ["nail", "abc", "user_1", "a-b-c", "x".repeat(32)]) expect(isValidUsername(ok)).toBe(true);
    for (const bad of ["ab", "Nail", "na il", "наиль", "x".repeat(33), "a'b", "", null]) {
      expect(isValidUsername(bad)).toBe(false);
    }
  });

  it("counts wrong codes and locks on the 10th", () => {
    const now = 1_000_000;
    let user = { failed_logins: 0, locked_until: null };
    for (let i = 1; i < MAX_FAILED_LOGINS; i++) {
      user = afterFailedLogin(user, now);
      expect(user).toEqual({ failed_logins: i, locked_until: null });
      expect(isLocked(user, now)).toBe(false);
    }
    user = afterFailedLogin(user, now);
    expect(user).toEqual({ failed_logins: 0, locked_until: now + LOCK_MS });
    expect(isLocked(user, now)).toBe(true);
    expect(isLocked(user, now + LOCK_MS - 1)).toBe(true);
    expect(isLocked(user, now + LOCK_MS)).toBe(false);
  });

  it("resets the counter after a successful login", () => {
    expect(afterSuccessfulLogin()).toEqual({ failed_logins: 0, locked_until: null });
  });
});

describe("cookies and request checks", () => {
  it("builds a long-lived, locked-down session cookie", () => {
    const cookie = sessionCookie("tok", SESSION_MAX_AGE);
    expect(cookie).toBe("sid=tok; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=31536000");
    expect(clearedSessionCookie()).toContain("Max-Age=0");
  });

  it("parses cookie headers", () => {
    expect(parseCookies("a=1; sid=abc-_x; b=2")).toEqual({ a: "1", sid: "abc-_x", b: "2" });
    expect(parseCookies("sid=first; sid=second").sid).toBe("first");
    expect(parseCookies(null)).toEqual({});
  });

  const post = (headers) => new Request("https://itgovorit.com/api/login", { method: "POST", headers });

  it("accepts same-origin JSON posts only", () => {
    expect(postProblem(post({ origin: "https://itgovorit.com", "content-type": "application/json" }))).toBeNull();
    expect(postProblem(post({ origin: "https://itgovorit.com", "content-type": "application/json; charset=utf-8" }))).toBeNull();
    expect(postProblem(post({ "content-type": "application/json" }))).toBe("Bad origin");
    expect(postProblem(post({ origin: "https://evil.com", "content-type": "application/json" }))).toBe("Bad origin");
    expect(postProblem(post({ origin: "http://itgovorit.com", "content-type": "application/json" }))).toBe("Bad origin");
    expect(postProblem(post({ origin: "https://itgovorit.com", "content-type": "text/plain" }))).toBe("Expected JSON");
  });
});

describe("sessions", () => {
  it("makes random url-safe tokens and hashes them to hex", async () => {
    const a = newToken();
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(newToken()).not.toBe(a);
    expect(await hashToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashToken(a)).toBe(await hashToken(a));
  });

  it("lasts a year", () => {
    expect(SESSION_MS).toBe(365 * DAY_MS);
    expect(isExpired(1000, 999)).toBe(false);
    expect(isExpired(1000, 1000)).toBe(true);
  });

  it("slides the expiry forward at most once a day", () => {
    const now = 10 * DAY_MS;
    const fresh = now + SESSION_MS; // just logged in
    expect(slidExpiry(fresh, now)).toBeNull();
    expect(slidExpiry(fresh, now + DAY_MS - 1)).toBeNull();
    expect(slidExpiry(fresh, now + DAY_MS)).toBe(now + DAY_MS + SESSION_MS);
  });
});

describe("user CLI SQL", () => {
  it("escapes quotes in string literals", () => {
    expect(sqlString("O'Brien")).toBe("'O''Brien'");
  });

  it("builds the insert and the reset", () => {
    expect(addSql("nail", "Наиль", "pbkdf2$1$AA==$AA==", 5)).toBe(
      "INSERT INTO users (username, display_name, password_hash, created_at) VALUES ('nail', 'Наиль', 'pbkdf2$1$AA==$AA==', 5);",
    );
    expect(addSql("nail", "", "h", 5)).toContain("'nail', NULL, 'h', 5");
    const reset = resetSql("nail", "h");
    expect(reset).toContain("DELETE FROM sessions");
    expect(reset).toContain("failed_logins = 0, locked_until = NULL");
  });
});
