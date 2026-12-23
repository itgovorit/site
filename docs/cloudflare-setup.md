# Cloudflare setup: going live with login and progress

The site runs on Cloudflare as a **Worker named `site`** with static assets, on
the custom domain `itgovorit.com`. (It appears under *Workers & Pages* in the
dashboard, but it is a Worker, not a Pages project.) Workers Builds, the GitHub
integration, builds and deploys it on every push.

What changes with this feature:

- `wrangler.toml` is now in the repo. On each push, Workers Builds runs
  `npx wrangler deploy`, which reads it: static files come from `dist/`,
  requests to `/api/*` run `worker/index.js`, and the D1 database `igi2` is
  bound as `DB`. Settings in this file override the dashboard.
- Pushing never changes the database schema. Migrations are applied by hand,
  **before** pushing code that needs them (step 2).

Done already: the D1 databases exist and `npx wrangler login` has been run.

## 1. Check the build settings (one time)

Workers & Pages → **site** → **Settings** → **Build**:

- Build command: `npm run build`
- Deploy command: `npx wrangler deploy`
- Non-production branch deploy command: `npx wrangler versions upload`
  (the default)
- Root directory: empty (`/`)

If the deploy command is different, change it to `npx wrangler deploy`.

## 2. Create the tables in the live database

In the project folder:

```sh
npx wrangler d1 migrations apply igi2 --remote
```

To check, go to Storage & Databases → D1 → **igi2** → **Tables**. You should see
`users`, `sessions` and `progress`.

## 3. Deploy

Commit and push to the production branch. Under Workers & Pages → site →
**Deployments**, the build should finish without errors.

To check, open <https://itgovorit.com/api/health>. It should show `{"ok":true}`.
The pages should look exactly as before, with "Войти" in the top right corner.

## 4. Create your first account and test it

```sh
npm run user:add -- nail "Наиль" --remote
```

The command prints the login and the 6-digit code. Log in at
<https://itgovorit.com/login/> on your phone and on your laptop. Finish a task
on one device, and it shows on the other's `/profile/` page.

## 5. Turn on Web Analytics (free page views)

1. Dashboard → **Analytics & Logs** → **Web Analytics** (or search
   "Web Analytics").
2. **Add a site**, choose the domain `itgovorit.com`, and keep **automatic
   setup** on. Cloudflare then adds the script to the pages itself, because the
   domain runs through Cloudflare. No code change and no redeploy are needed.
3. Numbers appear on the same Web Analytics page after the first visits.

## 6. Rate-limit the login (one free rule)

The code already locks a username for 15 minutes after 10 wrong codes. This
rule also slows down scripts hammering the login from one IP.

1. Open the domain **itgovorit.com** → **Security** → **Security rules**. In
   the older dashboard layout this is Security → WAF → Rate limiting rules.
2. **Create rule** → **Rate limiting rule**.
3. Name: `login brute force`
4. If incoming requests match: Field **URI Path**, Operator **equals**, Value
   `/api/login`
5. Characteristics: **IP** (the only option on the free plan)
6. When rate exceeds: **5** requests per **10 seconds**
7. Action: **Block**, duration **10 seconds**
8. **Deploy**

When it triggers, the login page says "Слишком много попыток. Подожди минуту."

## Notes

- **Preview branches** (`npx wrangler versions upload`) use the same `igi2`
  database. Workers have no separate preview bindings the way Pages does, so the
  `igi2-preview` database is not used. Previews only write data when someone
  logs in on a preview URL. To keep test data out of stats, test logins locally
  (see `docs/accounts.md`) rather than on previews. You can delete `igi2-preview`
  in the dashboard, or keep it for later.
- **Logs:** Workers & Pages → site → **Logs** shows API errors (observability
  stays on, as set in `wrangler.toml`).
- **Backups:** D1 → igi2 → **Time Travel** restores the database to any minute
  of the last 30 days.
- **Free plan limits:** the Workers free plan allows 100,000 requests a day, and
  only `/api/*` requests count. Visitors who never log in make no API requests
  at all. D1 free allows 5 million row reads a day.
