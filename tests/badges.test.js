import { describe, expect, it } from "vitest";
import { BADGES, computeBadges, newBadges } from "../src/lib/badges.js";
import { profileSections, progressMarks, progressSummary } from "../src/lib/progress-view.js";

// A small catalog so the rules can be checked in isolation.
const tasks = [
  { id: "a-task1", topic: "/a/", kind: "cards" },
  { id: "a-task2", topic: "/a/", kind: "quiz" },
  { id: "b-task1", topic: "/b/", kind: "quiz" },
  { id: "checkpoint-1-task1", topic: "/checkpoint-1/", kind: "quiz" },
  { id: "checkpoint-1-task2", topic: "/checkpoint-1/", kind: "quiz" },
  { id: "state-task2", topic: "/c/", kind: "quiz" },
];
const cards = [
  { title: "A", link: "/a/", sprint: 1 },
  { title: "B", link: "/b/", sprint: 1 },
  { title: "Checkpoint", link: "/checkpoint-1/", sprint: 1 },
  { title: "C", link: "/c/", sprint: 2 },
  { title: "Hidden", link: "/hidden/", sprint: 2, isActive: false },
];

const row = (task, fields = {}) => ({
  task,
  completions: 1,
  minMistakes: null,
  cleanAfterMistake: false,
  completedFriday: false,
  completedNight: false,
  ...fields,
});
const earned = (progress) => computeBadges(progress, tasks, cards).filter((b) => b.earned).map((b) => b.id);

describe("badges", () => {
  it("has ten badges, each with an icon, name and hint", () => {
    expect(BADGES).toHaveLength(10);
    for (const badge of BADGES) expect(badge.icon && badge.name && badge.hint).toBeTruthy();
  });

  it("earns nothing without progress, or with tasks only started", () => {
    expect(earned([])).toEqual([]);
    expect(earned([row("a-task2", { completions: 0 })])).toEqual([]);
  });

  it("Hello, World! for the first completion", () => {
    expect(earned([row("a-task2", { minMistakes: 3 })])).toEqual(["hello-world"]);
  });

  it("Сапёр for a clean quiz, never for flashcards", () => {
    expect(earned([row("a-task2", { minMistakes: 0 })])).toContain("saper");
    expect(earned([row("a-task1", { minMistakes: 0 })])).not.toContain("saper");
    expect(earned([row("a-task1")])).not.toContain("saper");
  });

  it("Practice makes perfect at three completions", () => {
    expect(earned([row("b-task1", { completions: 2 })])).not.toContain("practice");
    expect(earned([row("b-task1", { completions: 3 })])).toContain("practice");
  });

  it("git revert for a clean run after mistakes", () => {
    expect(earned([row("b-task1", { cleanAfterMistake: true, minMistakes: 0 })])).toContain("git-revert");
  });

  it("Full Stack for every task of one topic", () => {
    expect(earned([row("a-task1")])).not.toContain("full-stack");
    expect(earned([row("a-task1"), row("a-task2", { minMistakes: 2 })])).toContain("full-stack");
  });

  it("Спринт закрыт for every topic of a sprint, ignoring unreleased topics", () => {
    const sprint1 = [row("a-task1"), row("a-task2"), row("b-task1"), row("checkpoint-1-task1"), row("checkpoint-1-task2")];
    expect(earned(sprint1.slice(1))).not.toContain("sprint");
    expect(earned(sprint1)).toContain("sprint");
    // Sprint 2 has one released topic ("/c/") with one task.
    expect(earned([row("state-task2", { minMistakes: 1 })])).toContain("sprint");
  });

  it("Zero bugs in prod for a whole checkpoint without mistakes", () => {
    const one = row("checkpoint-1-task1", { minMistakes: 0 });
    expect(earned([one, row("checkpoint-1-task2", { minMistakes: 1 })])).not.toContain("zero-bugs");
    expect(earned([one, row("checkpoint-1-task2", { minMistakes: 0 })])).toContain("zero-bugs");
  });

  it("Форсаж for To be Racer without crashes", () => {
    expect(earned([row("state-task2", { minMistakes: 1 })])).not.toContain("forsazh");
    expect(earned([row("state-task2", { minMistakes: 0 })])).toContain("forsazh");
  });

  it("Friday Release and Ночной деплой from completion flags", () => {
    expect(earned([row("b-task1", { completedFriday: true })])).toContain("friday-release");
    expect(earned([row("b-task1", { completedNight: true })])).toContain("night-deploy");
    expect(earned([row("b-task1", { completions: 0, completedNight: true })])).not.toContain("night-deploy");
  });

  it("reports only newly earned badges", () => {
    const before = [row("a-task2", { minMistakes: 1 })];
    const after = [row("a-task2", { minMistakes: 0, cleanAfterMistake: true })];
    expect(newBadges(before, after, tasks, cards).map((b) => b.id)).toEqual(["saper", "git-revert"]);
    expect(newBadges(after, after, tasks, cards)).toEqual([]);
  });

  it("works with the real catalog: a clean race earns the three expected badges", () => {
    const ids = computeBadges([row("state-task2", { minMistakes: 0, maxScore: 11, bestScore: 11 })])
      .filter((b) => b.earned)
      .map((b) => b.id);
    expect(ids).toEqual(["hello-world", "saper", "forsazh"]);
  });
});

describe("progress view", () => {
  const progress = [row("a-task1"), row("b-task1", { completions: 0 })];

  it("marks finished tasks and counts per topic", () => {
    const marks = progressMarks(progress, tasks);
    expect([...marks.tasks]).toEqual(["a-task1"]);
    expect(marks.topics.get("/a/")).toEqual({ done: 1, total: 2 });
    expect(marks.topics.get("/b/")).toEqual({ done: 0, total: 1 });
  });

  it("groups the profile by sprint and topic", () => {
    const sections = profileSections(progress, tasks, cards);
    expect(sections.map((s) => s.sprint)).toEqual([1, 2]);
    expect(sections[0].topics.map((t) => [t.title, t.done, t.total])).toEqual([
      ["A", 1, 2],
      ["B", 0, 1],
      ["Checkpoint", 0, 2],
    ]);
    expect(sections[1].topics.map((t) => t.title)).toEqual(["C"]);
    expect(sections[0].topics[1].tasks[0].row).toMatchObject({ completions: 0 });
  });

  it("sums up", () => {
    expect(progressSummary(progress, tasks)).toEqual({ done: 1, total: 6 });
  });
});
