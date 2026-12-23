// Badges are not stored: they follow from the progress rows, so a badge can be
// added, renamed or retuned here without touching the database.

import defaultTasks from "../data/tasks.json";
import defaultCards from "../data/cards.json";

const done = (row) => Boolean(row && row.completions > 0);
const clean = (row) => done(row) && row.minMistakes === 0;

// Topics (cards.json "link") with their tasks, only for released topics.
function topicsOf(tasks, cards) {
  return cards
    .filter((card) => (card.isActive ?? true) && card.link)
    .map((card) => ({ link: card.link, sprint: card.sprint ?? 1, tasks: tasks.filter((t) => t.topic === card.link) }))
    .filter((topic) => topic.tasks.length > 0);
}

// Each rule gets { rows: Map(task id → row), tasks, topics }.
export const BADGES = [
  {
    id: "hello-world",
    icon: "👋",
    name: "Hello, World!",
    hint: "Пройди первое задание",
    rule: ({ rows }) => [...rows.values()].some(done),
  },
  {
    id: "saper",
    icon: "💣",
    name: "Сапёр",
    hint: "Пройди задание без единой ошибки (карточки не в счёт)",
    rule: ({ rows, tasks }) => tasks.some((t) => t.kind !== "cards" && clean(rows.get(t.id))),
  },
  {
    id: "practice",
    icon: "🔁",
    name: "Practice makes perfect",
    hint: "Пройди одно и то же задание 3 раза",
    rule: ({ rows }) => [...rows.values()].some((row) => row.completions >= 3),
  },
  {
    id: "git-revert",
    icon: "↩️",
    name: "git revert",
    hint: "Пройди без ошибок задание, в котором раньше ошибался",
    rule: ({ rows }) => [...rows.values()].some((row) => row.cleanAfterMistake),
  },
  {
    id: "full-stack",
    icon: "🥞",
    name: "Full Stack",
    hint: "Пройди все задания одной темы",
    rule: ({ rows, topics }) => topics.some((topic) => topic.tasks.every((t) => done(rows.get(t.id)))),
  },
  {
    id: "sprint",
    icon: "🏁",
    name: "Спринт закрыт",
    hint: "Пройди все темы одного спринта",
    rule: ({ rows, topics }) => {
      const sprints = new Set(topics.map((topic) => topic.sprint));
      return [...sprints].some((sprint) =>
        topics.filter((topic) => topic.sprint === sprint).every((topic) => topic.tasks.every((t) => done(rows.get(t.id)))),
      );
    },
  },
  {
    id: "zero-bugs",
    icon: "🐞",
    name: "Zero bugs in prod",
    hint: "Пройди все задания чекпоинта без ошибок",
    rule: ({ rows, topics }) =>
      topics.some((topic) => topic.link.startsWith("/checkpoint") && topic.tasks.every((t) => clean(rows.get(t.id)))),
  },
  {
    id: "forsazh",
    icon: "🏎️",
    name: "Форсаж",
    hint: "Доедь до финиша в To be Racer без единой аварии",
    rule: ({ rows }) => clean(rows.get("state-task2")),
  },
  {
    id: "friday-release",
    icon: "🍻",
    name: "Friday Release",
    hint: "Пройди задание в пятницу",
    rule: ({ rows }) => [...rows.values()].some((row) => done(row) && row.completedFriday),
  },
  {
    id: "night-deploy",
    icon: "🦉",
    name: "Ночной деплой",
    hint: "Пройди задание между полуночью и 5 утра",
    rule: ({ rows }) => [...rows.values()].some((row) => done(row) && row.completedNight),
  },
];

// Every badge with `earned: true | false`, in display order.
export function computeBadges(progress, tasks = defaultTasks, cards = defaultCards) {
  const context = {
    rows: new Map((progress ?? []).map((row) => [row.task, row])),
    tasks,
    topics: topicsOf(tasks, cards),
  };
  return BADGES.map(({ rule, ...badge }) => ({ ...badge, earned: Boolean(rule(context)) }));
}

// Badges earned in `after` that were not in `before`.
export function newBadges(before, after, tasks = defaultTasks, cards = defaultCards) {
  const had = new Set(computeBadges(before, tasks, cards).filter((b) => b.earned).map((b) => b.id));
  return computeBadges(after, tasks, cards).filter((b) => b.earned && !had.has(b.id));
}
