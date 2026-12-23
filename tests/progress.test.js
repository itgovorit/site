import { describe, expect, it } from "vitest";
import { EMPTY_ROW, mergeProgress, parseEvent, TASK_IDS, toClient } from "../worker/lib/progress.js";
import tasks from "../src/data/tasks.json";

const ev = (type, extra = {}) => ({ task: "state-task2", type, score: null, max: null, mistakes: null, localHour: 12, localWeekday: 2, ...extra });

describe("task catalog", () => {
  it("lists 20 tasks, each with an existing page folder name and a kind", () => {
    expect(tasks).toHaveLength(20);
    expect(TASK_IDS.size).toBe(20);
    for (const task of tasks) {
      expect(task.id).toMatch(/-task/);
      expect(task.topic).toMatch(/^\/[a-z0-9-]+\/$/);
      expect(["quiz", "cards"]).toContain(task.kind);
    }
    expect(tasks.filter((t) => t.kind === "cards").map((t) => t.id)).toEqual(["abc-task1", "instructions-task1", "state-task1"]);
  });
});

describe("parseEvent", () => {
  it("accepts a valid event", () => {
    expect(parseEvent({ task: "state-task2", type: "complete", score: 11, max: 11, mistakes: 0, localHour: 3, localWeekday: 5 })).toEqual({
      task: "state-task2",
      type: "complete",
      score: 11,
      max: 11,
      mistakes: 0,
      localHour: 3,
      localWeekday: 5,
    });
  });

  it("rejects unknown tasks and types", () => {
    expect(parseEvent({ task: "nope", type: "start" })).toBeNull();
    expect(parseEvent({ task: "state-task2", type: "win" })).toBeNull();
    expect(parseEvent(null)).toBeNull();
    expect(parseEvent("x")).toBeNull();
  });

  it("clamps numbers and drops non-numbers", () => {
    const e = parseEvent({ task: "state-task2", type: "complete", score: 5000, max: -3, mistakes: "2", localHour: 24, localWeekday: 2.5 });
    expect(e).toMatchObject({ score: 1000, max: 0, mistakes: null, localHour: null, localWeekday: null });
  });
});

describe("mergeProgress", () => {
  const now = 1000;

  it("start creates the row once", () => {
    const row = mergeProgress(null, ev("start"), now);
    expect(row).toEqual({ ...EMPTY_ROW, started_at: now });
    expect(mergeProgress(row, ev("start"), 2000).started_at).toBe(now);
  });

  it("fail marks mistakes without completing", () => {
    const row = mergeProgress(null, ev("fail"), now);
    expect(row.had_mistakes).toBe(1);
    expect(row.completions).toBe(0);
  });

  it("complete counts runs and keeps the best results", () => {
    let row = mergeProgress(null, ev("complete", { score: 6, max: 11, mistakes: 4 }), now);
    expect(row).toMatchObject({ completions: 1, best_score: 6, max_score: 11, min_mistakes: 4, had_mistakes: 1, first_completed_at: now, last_completed_at: now });
    row = mergeProgress(row, ev("complete", { score: 3, max: 11, mistakes: 7 }), 2000);
    expect(row).toMatchObject({ completions: 2, best_score: 6, min_mistakes: 4, first_completed_at: now, last_completed_at: 2000 });
  });

  it("flags a clean run after earlier mistakes", () => {
    let row = mergeProgress(null, ev("complete", { mistakes: 0 }), now);
    expect(row.clean_after_mistake).toBe(0); // clean from the start is not a comeback
    row = mergeProgress(null, ev("fail"), now);
    row = mergeProgress(row, ev("complete", { mistakes: 0 }), now);
    expect(row.clean_after_mistake).toBe(1);
    expect(row.min_mistakes).toBe(0);
  });

  it("leaves mistakes alone for flashcards (null)", () => {
    const row = mergeProgress(null, { ...ev("complete", { score: 9, max: 9 }), task: "state-task1" }, now);
    expect(row).toMatchObject({ completions: 1, min_mistakes: null, had_mistakes: 0, clean_after_mistake: 0 });
  });

  it("sets the Friday and night flags from local time", () => {
    expect(mergeProgress(null, ev("complete", { localWeekday: 5 }), now).completed_friday).toBe(1);
    expect(mergeProgress(null, ev("complete", { localWeekday: 4 }), now).completed_friday).toBe(0);
    expect(mergeProgress(null, ev("complete", { localHour: 0 }), now).completed_night).toBe(1);
    expect(mergeProgress(null, ev("complete", { localHour: 4 }), now).completed_night).toBe(1);
    expect(mergeProgress(null, ev("complete", { localHour: 5 }), now).completed_night).toBe(0);
    expect(mergeProgress(null, ev("complete", { localHour: null }), now).completed_night).toBe(0);
    // A start at night is not a night deploy.
    expect(mergeProgress(null, ev("start", { localHour: 2 }), now).completed_night).toBe(0);
  });

  it("maps rows to the browser shape", () => {
    const row = mergeProgress(null, ev("complete", { score: 1, max: 2, mistakes: 0, localWeekday: 5 }), now);
    expect(toClient({ task_id: "state-task2", ...row })).toMatchObject({
      task: "state-task2",
      completions: 1,
      bestScore: 1,
      maxScore: 2,
      minMistakes: 0,
      completedFriday: true,
      completedNight: false,
    });
  });
});
