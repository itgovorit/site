// Reports task progress for a logged-in user. Task pages call:
//
//   track.start("state-task2")                       on load
//   track.fail("state-task2")                        when a run goes wrong
//   track.complete("state-task2", { score, max, mistakes })   at the finish
//
// When nobody is logged in, every call does nothing and sends nothing.
// Errors only reach the console; a task never breaks because of tracking.
// A completion that earns new badges shows them as toasts.

import { getMe, hasSession, cachedMe, clearMe, postJson, updateProgress } from "./session.js";
import { newBadges } from "./badges.js";
import { announceBadges } from "../components/toast.js";

async function send(task, type, result = {}) {
  if (!hasSession()) return null;
  const now = new Date();
  try {
    const response = await postJson("/api/progress", {
      task,
      type,
      ...result,
      // The user's own clock, for the Friday and night badges.
      localHour: now.getHours(),
      localWeekday: now.getDay(),
    });
    if (response.status === 401) {
      clearMe();
      return null;
    }
    if (!response.ok) throw new Error(`/api/progress: ${response.status}`);
    const { progress } = await response.json();
    updateProgress(progress);
    return progress;
  } catch (err) {
    console.warn("[track]", err);
    return null;
  }
}

export const track = {
  start: (task) => send(task, "start"),
  fail: (task) => send(task, "fail"),
  async complete(task, { score = null, max = null, mistakes = null } = {}) {
    if (!hasSession()) return null;
    // Progress as it was, to tell which badges are new.
    const before = (await getMe())?.progress ?? [];
    const row = await send(task, "complete", { score, max, mistakes });
    if (row) announceBadges(newBadges(before, cachedMe()?.progress ?? []));
    return row;
  },
};
