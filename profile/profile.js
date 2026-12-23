import "../src/style.css";
import { Header } from "../src/components/header.js";
import { hasSession, logout, refreshMe } from "../src/lib/session.js";
import { computeBadges } from "../src/lib/badges.js";
import { profileSections, progressSummary } from "../src/lib/progress-view.js";
import { escapeHtml } from "../src/lib/html.js";

const LOGIN = "/login/?next=/profile/";

function BadgeCard(badge) {
  const look = badge.earned ? "bg-base-200" : "bg-base-100 opacity-50 grayscale";
  return `
    <li class="flex items-start gap-3 rounded-box border border-base-300 p-3 ${look}">
      <span class="text-3xl" aria-hidden="true">${badge.icon}</span>
      <div>
        <p class="font-bold">${escapeHtml(badge.name)}${badge.earned ? "" : ' <span class="sr-only">(ещё не получен)</span>'}</p>
        <p class="text-sm text-base-content/70">${escapeHtml(badge.hint)}</p>
      </div>
    </li>`;
}

// One task line: name, then what was achieved.
function TaskRow(task) {
  const row = task.row;
  const facts = [];
  if (task.done) {
    facts.push(row.completions > 1 ? `пройдено ×${row.completions}` : "пройдено");
    if (row.bestScore != null && row.maxScore) facts.push(`лучший счёт ${row.bestScore}/${row.maxScore}`);
    if (task.kind !== "cards" && row.minMistakes != null) {
      facts.push(row.minMistakes === 0 ? "без ошибок" : `меньше всего ошибок: ${row.minMistakes}`);
    }
  } else if (row) {
    facts.push("начато");
  }
  return `
    <li class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
      <a href="/${task.id}/" class="link link-hover">
        <span class="${task.done ? "text-success" : "text-base-content/40"}" aria-hidden="true">${task.done ? "✓" : "○"}</span>
        ${escapeHtml(task.title)}
      </a>
      <span class="text-sm text-base-content/70">${facts.join(" · ") || "—"}</span>
    </li>`;
}

function Topic(topic) {
  const all = topic.done === topic.total;
  return `
    <section class="rounded-box border border-base-300 p-4">
      <h3 class="flex items-center justify-between gap-2 font-bold">
        <a href="${topic.link}" class="link link-hover">${escapeHtml(topic.title)}</a>
        <span class="badge ${all ? "badge-success" : "badge-ghost"}">${topic.done}/${topic.total}</span>
      </h3>
      <ul class="divide-y divide-base-300">${topic.tasks.map(TaskRow).join("")}</ul>
    </section>`;
}

function Profile(me) {
  const badges = computeBadges(me.progress);
  const earned = badges.filter((b) => b.earned).length;
  const summary = progressSummary(me.progress);
  return `
    <section class="mx-auto max-w-3xl space-y-10 px-4 py-10">
      <div class="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 class="text-3xl font-bold">Привет, ${escapeHtml(me.user.displayName)} 👋</h1>
          <p class="pt-2 text-base-content/70">
            Пройдено заданий: <strong>${summary.done} из ${summary.total}</strong> ·
            значков: <strong>${earned} из ${badges.length}</strong>
          </p>
        </div>
        <button type="button" id="logout" class="btn btn-outline btn-sm">Выйти</button>
      </div>

      <div>
        <h2 class="pb-4 text-2xl font-bold">Значки</h2>
        <ul class="grid grid-cols-1 gap-3 sm:grid-cols-2">${badges.map(BadgeCard).join("")}</ul>
      </div>

      <div class="space-y-8">
        <h2 class="text-2xl font-bold">Прогресс</h2>
        ${profileSections(me.progress)
          .map(
            ({ sprint, topics }) => `
              <div class="space-y-4">
                <h3 class="text-lg font-semibold text-base-content/70">Спринт ${sprint}</h3>
                ${topics.map(Topic).join("")}
              </div>`,
          )
          .join("")}
      </div>
    </section>`;
}

function Loading() {
  return `<div class="flex justify-center py-20"><span class="loading loading-spinner loading-lg"></span></div>`;
}

document.querySelector("#app").innerHTML = `${Header({ backHref: "/" })}<main id="profile">${Loading()}</main>`;

async function load() {
  if (!hasSession()) return location.replace(LOGIN);
  // Always ask the server: progress from other devices shows up here.
  const me = await refreshMe();
  if (!me) return location.replace(LOGIN);
  document.querySelector("#profile").innerHTML = Profile(me);
  document.querySelector("#logout").addEventListener("click", async (event) => {
    event.currentTarget.disabled = true;
    await logout();
    location.assign("/");
  });
}

load();
