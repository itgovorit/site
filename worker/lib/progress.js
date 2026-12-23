// One progress row per user and task. A task page reports three kinds of
// event; mergeProgress folds one into the stored row. Pure, so it is tested
// without a database.
//
//   start     the page was opened; creates the row
//   fail      a run went wrong (a crash, game over)
//   complete  a run was finished, with score / max / mistakes when the task
//             has them (flashcards send mistakes = null)

import tasks from "../../src/data/tasks.json" with { type: "json" };

export const TASK_IDS = new Set(tasks.map((task) => task.id));
const TYPES = new Set(["start", "fail", "complete"]);
const LIMIT = 1000;

export const EMPTY_ROW = Object.freeze({
  started_at: null,
  completions: 0,
  best_score: null,
  max_score: null,
  min_mistakes: null,
  had_mistakes: 0,
  clean_after_mistake: 0,
  completed_friday: 0,
  completed_night: 0,
  first_completed_at: null,
  last_completed_at: null,
});

// A whole number in [min, max], or null for anything else.
function intIn(value, min, max) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, Math.round(value)));
}

// The event from a request body, or null if it is not a valid one.
export function parseEvent(body) {
  if (!body || typeof body !== "object") return null;
  if (!TASK_IDS.has(body.task) || !TYPES.has(body.type)) return null;
  const hour = intIn(body.localHour, 0, 23);
  const weekday = intIn(body.localWeekday, 0, 6);
  return {
    task: body.task,
    type: body.type,
    score: intIn(body.score, 0, LIMIT),
    max: intIn(body.max, 0, LIMIT),
    mistakes: intIn(body.mistakes, 0, LIMIT),
    // Only exact values count for the time badges.
    localHour: hour === body.localHour ? hour : null,
    localWeekday: weekday === body.localWeekday ? weekday : null,
  };
}

export function mergeProgress(row, event, now) {
  const next = { ...EMPTY_ROW, ...row };
  next.started_at ??= now;
  if (event.type === "fail") next.had_mistakes = 1;
  if (event.type !== "complete") return next;

  const { score, max, mistakes } = event;
  next.completions += 1;
  if (score != null) next.best_score = next.best_score == null ? score : Math.max(next.best_score, score);
  if (max != null) next.max_score = max;
  if (mistakes != null) {
    next.min_mistakes = next.min_mistakes == null ? mistakes : Math.min(next.min_mistakes, mistakes);
    // A clean run after an earlier one with mistakes.
    if (mistakes === 0 && next.had_mistakes) next.clean_after_mistake = 1;
    if (mistakes > 0) next.had_mistakes = 1;
  }
  // getDay(): Sunday is 0, Friday is 5.
  if (event.localWeekday === 5) next.completed_friday = 1;
  if (event.localHour != null && event.localHour < 5) next.completed_night = 1;
  next.first_completed_at ??= now;
  next.last_completed_at = now;
  return next;
}

// The row as the browser sees it.
export function toClient(row) {
  return {
    task: row.task_id,
    startedAt: row.started_at,
    completions: row.completions,
    bestScore: row.best_score,
    maxScore: row.max_score,
    minMistakes: row.min_mistakes,
    hadMistakes: Boolean(row.had_mistakes),
    cleanAfterMistake: Boolean(row.clean_after_mistake),
    completedFriday: Boolean(row.completed_friday),
    completedNight: Boolean(row.completed_night),
    firstCompletedAt: row.first_completed_at,
    lastCompletedAt: row.last_completed_at,
  };
}

const COLUMNS = Object.keys(EMPTY_ROW);

export async function loadProgress(db, userId) {
  const { results } = await db
    .prepare(`SELECT task_id, ${COLUMNS.join(", ")} FROM progress WHERE user_id = ? ORDER BY task_id`)
    .bind(userId)
    .all();
  return results.map(toClient);
}

export async function saveEvent(db, userId, event, now) {
  const row = await db
    .prepare(`SELECT ${COLUMNS.join(", ")} FROM progress WHERE user_id = ? AND task_id = ?`)
    .bind(userId, event.task)
    .first();
  const next = mergeProgress(row, event, now);
  await db
    .prepare(
      `INSERT INTO progress (user_id, task_id, ${COLUMNS.join(", ")})
       VALUES (?, ?, ${COLUMNS.map(() => "?").join(", ")})
       ON CONFLICT (user_id, task_id) DO UPDATE SET
       ${COLUMNS.map((c) => `${c} = excluded.${c}`).join(", ")}`,
    )
    .bind(userId, event.task, ...COLUMNS.map((c) => next[c]))
    .run();
  return toClient({ task_id: event.task, ...next });
}
