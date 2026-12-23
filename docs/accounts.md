# Accounts, local development and data

## Managing supporters

Run these in the project folder. Add `--remote` to change the **live** database.
Without it, they change the local dev database.

| What | Command |
|---|---|
| New account | `npm run user:add -- <login> ["Display name"] --remote` |
| New code (forgotten code, or locked out) | `npm run user:reset -- <login> --remote` |

- The login must be 3–32 characters: lowercase `a–z`, `0–9`, `_` or `-`. The
  display name is what the header and profile show (for example "Наиль").
- The code is 6 random digits. It is printed once and only its hash is stored,
  so it cannot be looked up later. If it's lost, run `user:reset`.
- `user:reset` also lifts a lockout and logs the user out on every device.
- Lockout: after 10 wrong codes in a row, that login is blocked for 15 minutes.
  It lifts by itself, or straight away with `user:reset`.
- Sessions last a year from the last visit, so regular users never need to log in
  again.

### Deleting an account

In D1 → igi2 → **Console**:

```sql
DELETE FROM progress WHERE user_id = (SELECT id FROM users WHERE username = 'login');
DELETE FROM sessions WHERE user_id = (SELECT id FROM users WHERE username = 'login');
DELETE FROM users WHERE username = 'login';
```

D1 enforces foreign keys, so the last line alone also removes the user's
progress and sessions. The first two lines just make it explicit.

### Listing accounts

```sql
SELECT id, username, display_name, datetime(created_at / 1000, 'unixepoch') AS created_utc FROM users;
```

## Stats

`docs/stats.sql` has ready-made queries: started and finished counts per task,
finish rate, scores and mistakes, per-user totals, active users, and badge
counts. Paste one at a time into D1 → igi2 → Console.

## Changing the database schema

1. Add a new file in `migrations/` (for example `0002_something.sql`). Never edit
   a migration that has already been applied.
2. Locally: `npm run db:migrate`
3. Live, **before** pushing the code that needs it:
   `npx wrangler d1 migrations apply igi2 --remote`
4. Then push.

## Local development

You need two terminals:

```sh
npm run build          # once: the API server serves dist/ for non-API paths
npm run db:migrate     # once: creates the local database in .wrangler/
npm run dev:api        # terminal 1: Worker + local D1 on http://localhost:8787
npm run dev            # terminal 2: Vite on http://localhost:5173 (proxies /api)
npm run user:add -- nail "Наиль"   # a local test account
```

Open <http://localhost:5173/login/> in **Chrome or Firefox**. They accept the
`Secure` session cookie on plain `http://localhost`. Safari may not, and then
the login wouldn't stick.

Tests: `npm test`.

Local wrangler is pinned to 4.86, the last version that runs on Node 20. It
supports compatibility dates up to 2026-05-03, which is why `wrangler.toml` uses
that date. After upgrading to Node 22, you can update wrangler and the date.

## Where things are

| Path | What |
|---|---|
| `wrangler.toml` | Worker config: assets, `/api/*` routing, D1 binding |
| `migrations/` | Database schema |
| `worker/index.js` | API routes: login, logout, me, progress, health |
| `worker/lib/` | Password hashing, sessions, lockout, progress merging |
| `scripts/user.js` | The `user:add` / `user:reset` CLI |
| `src/data/tasks.json` | Task catalog: id (page folder), topic, kind (`quiz` / `cards`), title |
| `src/lib/track.js` | `track.start / fail / complete`, called from task pages |
| `src/lib/badges.js` | Badge definitions and rules |
| `src/lib/session.js` | Browser-side login state |
| `login/`, `profile/` | The two new pages |

### Adding a new task page

1. Add it to `src/data/tasks.json` with the page's folder name as `id`.
   The server rejects progress for ids that aren't listed.
2. In the page JS: `import { track } from "../src/lib/track.js";`, then call
   `track.start(TASK)` on load and
   `track.complete(TASK, { score, max, mistakes })` at the finish.
   Flashcards use `cardsSeen()` from `src/lib/seen-cards.js` instead.
