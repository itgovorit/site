// The right corner of the header: "Войти" for visitors, the user's name for
// supporters. For a logged-in user it also marks finished tasks and topics on
// the page and shows any badge toasts waiting from the previous page.

import { cachedMe, getMe, hasSession } from "../lib/session.js";
import { progressMarks } from "../lib/progress-view.js";
import { escapeHtml } from "../lib/html.js";
import { showQueuedToasts } from "./toast.js";

function LoginLink() {
  const here = location.pathname.startsWith("/login/") ? "" : `?next=${encodeURIComponent(location.pathname)}`;
  return `<a href="/login/${here}" class="btn btn-ghost btn-sm">Войти</a>`;
}

function UserLink(user) {
  return `
    <a href="/profile/" class="btn btn-ghost btn-sm max-w-[10rem]" aria-label="Профиль">
      <span aria-hidden="true">👤</span>
      <span class="truncate">${escapeHtml(user.displayName)}</span>
    </a>`;
}

function render(slot, me) {
  slot.innerHTML = me ? UserLink(me.user) : LoginLink();
}

// ✓ on finished task buttons, "done/total" on topic cards. Only links inside
// <main>, so the header is left alone; each link is marked once.
export function decorateProgress(progress) {
  const marks = progressMarks(progress);
  for (const id of marks.tasks) {
    document.querySelectorAll(`main a[href="/${id}/"]:not([data-progress])`).forEach((link) => {
      link.dataset.progress = "done";
      link.insertAdjacentHTML("beforeend", ` <span class="progress-mark" aria-label="пройдено">✓</span>`);
    });
  }
  for (const [topic, { done, total }] of marks.topics) {
    if (!done) continue;
    document.querySelectorAll(`main a.lesson-card[href="${topic}"]:not([data-progress])`).forEach((card) => {
      card.dataset.progress = `${done}/${total}`;
      const all = done === total;
      card.querySelector(".card-title")?.insertAdjacentHTML(
        "beforeend",
        `<span class="badge badge-sm ${all ? "badge-success" : "badge-ghost"}" aria-label="пройдено ${done} из ${total}">${all ? "✓ " : ""}${done}/${total}</span>`,
      );
    });
  }
}

let started = false;

export async function initAuthSlot() {
  if (started) return;
  started = true;
  showQueuedToasts();
  const slot = document.querySelector("#auth-slot");
  if (!slot) return;
  if (!hasSession()) return render(slot, null);
  // The cached name goes in at once; the server answer follows if needed.
  const cached = cachedMe();
  if (cached) render(slot, cached);
  const me = await getMe();
  render(slot, me);
  if (me) decorateProgress(me.progress);
}
