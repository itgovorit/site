import "../src/style.css";
import { Header } from "../src/components/header.js";
import { track } from "../src/lib/track.js";
import { cardsSeen } from "../src/lib/seen-cards.js";

import items from "../src/data/state/task1.json";

// Progress id of this task (src/data/tasks.json).
const TASK = "state-task1";

// Card illustrations, keyed by file name (e.g. "stuck.png").
const imageModules = import.meta.glob("../src/img/state/task1/*.png", {
  eager: true,
  import: "default",
});
const imageByFile = Object.fromEntries(
  Object.entries(imageModules).map(([path, url]) => [path.split("/").pop(), url]),
);

// Word pronunciation clips, keyed by file name (e.g. "stuck.mp3"). Only URL
// strings are imported here; the .mp3 bytes load on demand when Play is
// pressed. The folder may still be empty — a card without its clip simply
// renders without the speaker button.
const audioModules = import.meta.glob("../src/audio/state/task1/*.mp3", {
  eager: true,
  import: "default",
});
const audioByFile = Object.fromEntries(
  Object.entries(audioModules).map(([path, url]) => [path.split("/").pop(), url]),
);

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const speakerIcon = `
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" class="h-5 w-5" aria-hidden="true">
    <path d="M13.5 4.06c0-1.336-1.616-2.005-2.56-1.06l-4.5 4.5H4.508c-1.141 0-2.318.664-2.66 1.905A9.76 9.76 0 0 0 1.5 12c0 .898.121 1.768.35 2.595.341 1.24 1.518 1.905 2.659 1.905h1.93l4.5 4.5c.945.945 2.561.276 2.561-1.06V4.06ZM18.584 5.106a.75.75 0 0 1 1.06 0c3.808 3.807 3.808 9.98 0 13.788a.75.75 0 0 1-1.06-1.06 8.25 8.25 0 0 0 0-11.668.75.75 0 0 1 0-1.06Z" />
    <path d="M15.932 7.757a.75.75 0 0 1 1.061 0 6 6 0 0 1 0 8.486.75.75 0 0 1-1.06-1.061 4.5 4.5 0 0 0 0-6.364.75.75 0 0 1 0-1.06Z" />
  </svg>
`;

function Explanation() {
  return `
    <section class="mx-auto max-w-3xl space-y-4 px-4 py-10 leading-relaxed">
      <h1 class="text-3xl font-bold">Состояния 🫠</h1>
      <p>
        Листай карточки, слушай и повторяй. Перевод спрятан — сначала попробуй
        догадаться по картинке, потом кликни по нему, чтобы проверить себя.
      </p>
    </section>
  `;
}

// One stacked layer of the fade stage. Everything sits on a single face:
// picture on top, then the word with its sound, the hidden translation, and the
// explanation as a note at the bottom.
function Slide(item, i) {
  const image = imageByFile[item.image];
  // The doodles around the character: a separate transparent layer drawn
  // behind it, faded in once the card itself has appeared (see .state-bg).
  const background = item.background ? imageByFile[item.background] : null;
  const audio = item.sound ? audioByFile[item.sound] : null;
  const word = escapeHtml(item.word);

  const playButton = audio
    ? `<button type="button" class="play btn btn-circle btn-secondary h-11 min-h-0 w-11 shrink-0"
         data-audio="${escapeHtml(item.sound)}" aria-label="Прослушать ${word}">${speakerIcon}</button>`
    : "";

  const transcription = item.transcription
    ? `<p class="font-mono text-sm text-base-content/50">${escapeHtml(item.transcription)}</p>`
    : "";

  const translation = item.translation
    ? `<span class="spoiler self-start rounded-full bg-base-200 px-3 py-1 text-sm">${escapeHtml(item.translation)}</span>`
    : "";

  // Explanations are authored content in our own data file and may contain
  // simple inline markup (<strong>, <i>, <code>…), so they are injected as HTML.
  const explanation = item.explanation
    ? `<p class="rounded-lg border-l-4 border-secondary/60 bg-base-200 px-4 py-3 text-sm leading-relaxed text-base-content/80">${item.explanation}</p>`
    : "";

  return `
    <article class="fade-slide card overflow-hidden bg-base-100 shadow-md" data-slide="${i}" aria-label="${word}">
      <figure class="relative aspect-[75/56] w-full bg-base-100">
        ${
          background
            ? `<img src="${background}" alt="" width="600" height="448" decoding="async" class="state-bg absolute inset-0 h-full w-full object-contain" />`
            : ""
        }
        ${
          image
            ? `<img src="${image}" alt="" width="600" height="448" decoding="async" class="relative h-full w-full object-contain" />`
            : `<span class="text-base-content/40">${escapeHtml(item.image)}</span>`
        }
      </figure>
      <div class="card-body gap-3 pt-4">
        <div class="flex items-center justify-between gap-3">
          <div>
            <h2 class="text-3xl font-bold leading-tight">${word}</h2>
            ${transcription}
          </div>
          ${playButton}
        </div>
        ${translation}
        ${explanation}
      </div>
    </article>
  `;
}

// Every card is stacked in the same grid cell, so moving between cards is a
// cross-fade rather than a sideways scroll. The stage grows to the tallest card,
// which keeps the arrows below it from jumping as the text length changes.
function Stage() {
  return `
    <section class="bg-base-200">
      <div class="mx-auto flex max-w-md flex-col items-center gap-6 px-4 py-12">
        <div id="stage" class="fade-stage w-full">
          ${items.map(Slide).join("")}
        </div>
        <div class="flex items-center gap-4">
          <button type="button" class="nav btn btn-circle" data-dir="-1" aria-label="Предыдущая карточка">❮</button>
          <span id="counter" class="w-16 text-center text-sm font-medium" aria-live="polite"></span>
          <button type="button" class="nav btn btn-circle" data-dir="1" aria-label="Следующая карточка">❯</button>
        </div>
      </div>
    </section>
  `;
}

function App() {
  return `
    ${Header({ backHref: "/state/#task1" })}
    <main>
      ${Explanation()}
      ${Stage()}
    </main>
  `;
}

// --- Fade stage: exactly one slide carries .is-active, the rest are faded out ---
let index = 0;
// Progress: done once every card has been shown.
let markSeen = null;

// Sides a background can be revealed from (CSS linear-gradient directions).
const WIPE_DIRECTIONS = ["to right", "to left", "to bottom", "to top"];

function randomWipe() {
  return WIPE_DIRECTIONS[Math.floor(Math.random() * WIPE_DIRECTIONS.length)];
}

function show(next) {
  const slides = [...document.querySelectorAll(".fade-slide")];
  const count = slides.length;
  if (!count) return;

  // Both directions wrap round, since a cross-fade has no edge to run into.
  slides[index]?.classList.remove("is-active");
  index = ((next % count) + count) % count;

  // The background wipes in from a different side each time. Set before the
  // slide is activated, so the wipe starts out already pointing the new way.
  const bg = slides[index].querySelector(".state-bg");
  if (bg) bg.style.setProperty("--wipe-dir", randomWipe());

  slides[index].classList.add("is-active");

  document.querySelector("#counter").textContent = `${index + 1} / ${count}`;
  markSeen ??= cardsSeen(TASK, count);
  markSeen(index);
}

// --- On-demand audio playback (one clip at a time) ---
let currentAudio = null;

function playSound(file) {
  const url = audioByFile[file];
  if (!url) return;
  if (currentAudio) {
    currentAudio.pause();
    currentAudio = null;
  }
  currentAudio = new Audio(url);
  currentAudio.play().catch(() => {});
}

function setup() {
  const root = document.querySelector("#app");
  if (!root) return;

  root.addEventListener("click", (event) => {
    const play = event.target.closest(".play");
    if (play) {
      playSound(play.dataset.audio);
      return;
    }

    // Reveal the blurred translation.
    const spoiler = event.target.closest(".spoiler");
    if (spoiler) {
      spoiler.classList.add("revealed");
      return;
    }

    const nav = event.target.closest(".nav");
    if (nav) show(index + Number(nav.dataset.dir));
  });

  // Arrow keys move through the cards too.
  document.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") show(index + 1);
    else if (event.key === "ArrowLeft") show(index - 1);
  });

  // The slides were only just inserted, so the browser has not computed their
  // hidden state yet and would show the first card with no transition at all.
  // Reading a layout property forces that, and the first card fades in too.
  void document.querySelector("#stage").offsetHeight;
  show(0);
}

document.querySelector("#app").innerHTML = App();
track.start(TASK);
setup();
