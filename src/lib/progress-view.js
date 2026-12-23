// Turns progress rows into what pages show: marks on task buttons and topic
// cards, and the sections of the profile page. Pure functions.

import defaultTasks from "../data/tasks.json";
import defaultCards from "../data/cards.json";

const done = (row) => Boolean(row && row.completions > 0);

// { tasks: Set of finished task ids, topics: Map(link → { done, total }) }
export function progressMarks(progress, tasks = defaultTasks) {
  const rows = new Map((progress ?? []).map((row) => [row.task, row]));
  const finished = new Set(tasks.filter((t) => done(rows.get(t.id))).map((t) => t.id));
  const topics = new Map();
  for (const task of tasks) {
    const mark = topics.get(task.topic) ?? { done: 0, total: 0 };
    mark.total += 1;
    if (finished.has(task.id)) mark.done += 1;
    topics.set(task.topic, mark);
  }
  return { tasks: finished, topics };
}

// Sprints → topics → tasks, for the profile page. Topics without tasks (or not
// released yet) are left out.
export function profileSections(progress, tasks = defaultTasks, cards = defaultCards) {
  const rows = new Map((progress ?? []).map((row) => [row.task, row]));
  const sprints = new Map();
  for (const card of cards) {
    if (!(card.isActive ?? true) || !card.link) continue;
    const topicTasks = tasks
      .filter((t) => t.topic === card.link)
      .map((t) => ({ ...t, row: rows.get(t.id) ?? null, done: done(rows.get(t.id)) }));
    if (!topicTasks.length) continue;
    const sprint = card.sprint ?? 1;
    if (!sprints.has(sprint)) sprints.set(sprint, []);
    sprints.get(sprint).push({
      title: card.title,
      link: card.link,
      tasks: topicTasks,
      done: topicTasks.filter((t) => t.done).length,
      total: topicTasks.length,
    });
  }
  return [...sprints.entries()].sort(([a], [b]) => a - b).map(([sprint, topics]) => ({ sprint, topics }));
}

// Totals for the profile header.
export function progressSummary(progress, tasks = defaultTasks) {
  const { tasks: finished } = progressMarks(progress, tasks);
  return { done: finished.size, total: tasks.length };
}
