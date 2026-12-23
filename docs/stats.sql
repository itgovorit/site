-- Ready-made stats queries. Paste one at a time into the Cloudflare dashboard:
-- Storage & Databases → D1 → igi2 → Console.
-- Or from the terminal:
--   npx wrangler d1 execute igi2 --remote --command "<query>"
-- Times are unix milliseconds; datetime(x / 1000, 'unixepoch') makes them readable (UTC).

-- 1. Per task: how many users opened it, finished it, and the finish rate.
SELECT task_id,
       COUNT(*) AS opened,
       SUM(completions > 0) AS finished,
       ROUND(100.0 * SUM(completions > 0) / COUNT(*)) AS finish_rate_pct,
       SUM(completions) AS total_runs
FROM progress
GROUP BY task_id
ORDER BY finish_rate_pct ASC;

-- 2. Per task: scores and mistakes of those who finished (cards have no mistakes).
SELECT task_id,
       COUNT(*) AS finished,
       ROUND(AVG(best_score), 1) AS avg_best_score,
       MAX(max_score) AS max_score,
       ROUND(AVG(min_mistakes), 1) AS avg_fewest_mistakes,
       SUM(min_mistakes = 0) AS mistake_free
FROM progress
WHERE completions > 0
GROUP BY task_id
ORDER BY avg_fewest_mistakes DESC;

-- 3. Per user: tasks finished and last activity.
SELECT u.username, u.display_name,
       SUM(p.completions > 0) AS tasks_finished,
       COUNT(p.task_id) AS tasks_opened,
       datetime(MAX(COALESCE(p.last_completed_at, p.started_at)) / 1000, 'unixepoch') AS last_activity_utc
FROM users u LEFT JOIN progress p ON p.user_id = u.id
GROUP BY u.id
ORDER BY tasks_finished DESC;

-- 4. Users active in the last 30 days (finished something, or opened a task for the first time).
SELECT COUNT(DISTINCT user_id) AS active_users_30d
FROM progress
WHERE COALESCE(last_completed_at, started_at) > (unixepoch() - 30 * 86400) * 1000;

-- 5. Badge-related counts: how many users have each flag on at least one task.
SELECT SUM(any_clean) AS saper_or_clean_run,
       SUM(any_comeback) AS git_revert,
       SUM(any_practice) AS practice_3x,
       SUM(any_friday) AS friday_release,
       SUM(any_night) AS night_deploy
FROM (
  SELECT user_id,
         MAX(min_mistakes = 0) AS any_clean,
         MAX(clean_after_mistake) AS any_comeback,
         MAX(completions >= 3) AS any_practice,
         MAX(completed_friday) AS any_friday,
         MAX(completed_night) AS any_night
  FROM progress
  GROUP BY user_id
);

-- 6. Accounts: total, never logged in, currently locked.
SELECT COUNT(*) AS accounts,
       SUM(id NOT IN (SELECT user_id FROM sessions) AND id NOT IN (SELECT user_id FROM progress)) AS never_used,
       SUM(locked_until > unixepoch() * 1000) AS locked_now
FROM users;
