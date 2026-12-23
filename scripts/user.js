#!/usr/bin/env node
// Creates supporter accounts and resets their codes. Runs on your machine and
// writes to D1 through wrangler (you are logged in with `npx wrangler login`).
//
//   npm run user:add -- <username> ["Display name"] [--remote]
//   npm run user:reset -- <username> [--remote]
//
// Without --remote it changes the local dev database; with --remote, the live
// one. The new 6-digit code is printed once, ready to paste into Telegram;
// only its hash is stored.

import { execFileSync } from "node:child_process";
import { randomInt } from "node:crypto";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../worker/lib/password.js";
import { generateCode, isValidUsername } from "../worker/lib/accounts.js";

const DATABASE = "igi2";
const SITE = "https://itgovorit.com/login/";

// SQL string literal: doubles any single quote.
export const sqlString = (value) => `'${String(value).replace(/'/g, "''")}'`;

export function addSql(username, displayName, passwordHash, now) {
  return `INSERT INTO users (username, display_name, password_hash, created_at) VALUES (${sqlString(username)}, ${
    displayName ? sqlString(displayName) : "NULL"
  }, ${sqlString(passwordHash)}, ${now});`;
}

// A new code also lifts a lockout and logs the user out everywhere.
export function resetSql(username, passwordHash) {
  const user = sqlString(username);
  return [
    `DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = ${user});`,
    `UPDATE users SET password_hash = ${sqlString(passwordHash)}, failed_logins = 0, locked_until = NULL WHERE username = ${user};`,
  ].join(" ");
}

const existsSql = (username) => `SELECT COUNT(*) AS n FROM users WHERE username = ${sqlString(username)};`;

function d1(sql, remote) {
  // Arguments are passed as an array: no shell, nothing to escape.
  const args = ["wrangler", "d1", "execute", DATABASE, remote ? "--remote" : "--local", "--json", "--command", sql];
  if (remote) args.push("--yes");
  const out = execFileSync("npx", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
  return JSON.parse(out);
}

function printCredentials(username, code, remote) {
  const line = "─".repeat(32);
  console.log(`\n${line}\n${remote ? SITE : "http://localhost:5173/login/"}\nЛогин: ${username}\nКод:   ${code}\n${line}\n`);
}

function fail(message) {
  console.error(`✘ ${message}`);
  process.exit(1);
}

async function main(argv) {
  const remote = argv.includes("--remote");
  const [command, username, ...rest] = argv.filter((arg) => arg !== "--remote");
  const displayName = rest.join(" ").trim();

  if (!["add", "reset"].includes(command) || !username) {
    fail('Usage: npm run user:add -- <username> ["Display name"] [--remote]\n       npm run user:reset -- <username> [--remote]');
  }
  if (!isValidUsername(username)) fail("Username: 3–32 characters, a–z, 0–9, _ or - (lowercase).");
  if (displayName.length > 64) fail("Display name: at most 64 characters.");

  const code = generateCode(randomInt);
  const passwordHash = await hashPassword(code);

  if (command === "add") {
    try {
      d1(addSql(username, displayName, passwordHash, Date.now()), remote);
    } catch {
      fail(`Could not add "${username}". Does the user exist already? (try user:reset)`);
    }
  } else {
    const found = d1(existsSql(username), remote)[0]?.results?.[0]?.n;
    if (!found) fail(`No user "${username}" in the ${remote ? "live" : "local"} database.`);
    d1(resetSql(username, passwordHash), remote);
  }
  printCredentials(username, code, remote);
}

// Run only when called as a script, not when imported by tests.
if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
