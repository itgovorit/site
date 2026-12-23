// Password hashing with PBKDF2-SHA256 through WebCrypto, which exists both in
// the Workers runtime and in Node 18+ (globalThis.crypto), so the CLI script
// that creates users and the login endpoint share this file.
//
// Stored format: pbkdf2$<iterations>$<base64 salt>$<base64 hash>
//
// Why 20,000 iterations, not more: the codes are 6 random digits that the
// owner generates, so they are never reused elsewhere, and a million
// possibilities fall to an offline search whatever the iteration count. The
// hash only has to keep the codes out of plain sight. Each iteration costs CPU
// on every login, and the Workers free plan allows 10 ms of CPU per request;
// 20,000 takes about 5 ms. The count is stored with each hash, so it can be
// raised later without breaking existing accounts.

export const ITERATIONS = 20_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

const encoder = new TextEncoder();

export function toBase64(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(text) {
  return Uint8Array.from(atob(text), (char) => char.charCodeAt(0));
}

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations }, key, HASH_BITS);
  return new Uint8Array(bits);
}

export async function hashPassword(password, { iterations = ITERATIONS } = {}) {
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const hash = await derive(password, salt, iterations);
  return `pbkdf2$${iterations}$${toBase64(salt)}$${toBase64(hash)}`;
}

// Splits a stored hash into its parts, or returns null if it is malformed.
export function parseHash(stored) {
  const parts = String(stored).split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return null;
  const iterations = Number(parts[1]);
  if (!Number.isInteger(iterations) || iterations < 1 || iterations > 100_000) return null;
  try {
    return { iterations, salt: fromBase64(parts[2]), hash: fromBase64(parts[3]) };
  } catch {
    return null;
  }
}

// Compares every byte, so the time taken does not hint at how much matched.
function sameBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function verifyPassword(password, stored) {
  const parsed = parseHash(stored);
  if (!parsed) return false;
  const hash = await derive(String(password), parsed.salt, parsed.iterations);
  return sameBytes(hash, parsed.hash);
}

// A well-formed hash that matches no code. Checking against it when the
// username does not exist makes that answer take as long as a real check.
export const DUMMY_HASH = `pbkdf2$${ITERATIONS}$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=`;
