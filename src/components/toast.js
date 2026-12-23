// "New badge" toasts. A badge goes into a queue in sessionStorage first and
// leaves it only when it is put on screen, so one earned just as the user
// leaves the page shows up on the next page instead.

import { escapeHtml } from "../lib/html.js";

const QUEUE_KEY = "igi2:toasts";
const SHOW_MS = 6000;

function readQueue() {
  try {
    return JSON.parse(sessionStorage.getItem(QUEUE_KEY)) ?? [];
  } catch {
    return [];
  }
}

function writeQueue(items) {
  try {
    if (items.length) sessionStorage.setItem(QUEUE_KEY, JSON.stringify(items));
    else sessionStorage.removeItem(QUEUE_KEY);
  } catch {
    // Storage blocked: the toast just will not carry over.
  }
}

// Queues badges ({ icon, name, hint }) and shows them.
export function announceBadges(badges) {
  if (!badges.length) return;
  writeQueue([...readQueue(), ...badges.map(({ icon, name, hint }) => ({ icon, name, hint }))]);
  showQueuedToasts();
}

function container() {
  let box = document.querySelector("#toasts");
  if (!box) {
    box = document.createElement("div");
    box.id = "toasts";
    box.className = "toast toast-end toast-bottom z-50";
    box.setAttribute("aria-live", "polite");
    document.body.append(box);
  }
  return box;
}

function Toast({ icon, name, hint }) {
  return `
    <div class="badge-toast alert alert-success cursor-pointer shadow-lg" role="status">
      <span class="text-3xl" aria-hidden="true">${escapeHtml(icon)}</span>
      <div>
        <p class="text-xs uppercase opacity-70">Новый значок</p>
        <p class="font-bold">${escapeHtml(name)}</p>
        <p class="text-sm">${escapeHtml(hint)}</p>
      </div>
    </div>`;
}

// Puts everything waiting in the queue on screen. Runs on every page load.
export function showQueuedToasts() {
  const items = readQueue();
  if (!items.length || typeof document === "undefined" || !document.body) return;
  writeQueue([]);
  const box = container();
  for (const item of items) {
    box.insertAdjacentHTML("beforeend", Toast(item));
    const toast = box.lastElementChild;
    const close = () => toast.remove();
    toast.addEventListener("click", close);
    setTimeout(close, SHOW_MS);
  }
}
