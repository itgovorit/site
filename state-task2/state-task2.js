import "../src/style.css";
import { Header } from "../src/components/header.js";
import { track } from "../src/lib/track.js";
import data from "../src/data/state/task2.json";
import carUrl from "../src/img/state/task-2/car.png";
import carFrontUrl from "../src/img/state/task-2/car-front.png";

// Progress id of this task (src/data/tasks.json).
const TASK = "state-task2";

// --- Tuning -----------------------------------------------------------------

// How fast the road rolls under the car, in pixels per second.
const SPEED = 110;
// Extra speed added after every sentence driven through correctly.
const SPEED_STEP = 12;
// Road distance before the first word, so the player has time to look.
const START_D = 260;
// Distance between the words of one sentence.
const ROW_GAP = 210;
// Distance between the last word of a sentence and the first of the next.
const SENTENCE_GAP = 320;
// How far the car rolls past the finish line before the win screen.
const FINISH_ROLL = 140;

const CAR_W = 32; // px; the image is 108×200, so the height follows the ratio
const CAR_H = Math.round((CAR_W * 200) / 108);
// Gap between the car and the bottom of the box. Generous, so on a phone the
// car stays clear of the bottom edge of the screen.
const CAR_BOTTOM = 48;
const LANES = 3;
const LANE_W = 100 / LANES; // %

// ---------------------------------------------------------------------------

// Each sentence is a list of parts. A part with one word is painted on the
// road; a part with several is a row of walls, and the first word is the
// correct one (the lanes are shuffled when the course is built).
const SENTENCES = data.sentences;

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Fisher–Yates shuffle (returns a new array).
function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const correctSentence = (sentence) => sentence.parts.map((part) => part[0]).join(" ");

// --- Sound ------------------------------------------------------------------
//
// Retro bleeps synthesised with the Web Audio API, as in checkpoint 1 task 2.
// The context is created on the first START press, because browsers only allow
// audio to begin from a user gesture.

const VOLUME = 0.15;
let audio = null;

function unlockAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  audio ??= new Ctx();
  if (audio.state === "suspended") audio.resume();
}

// One note: an oscillator through a gain envelope, so it never clicks.
// `to` slides the pitch.
function tone({ freq, to = freq, at = 0, duration = 0.12, type = "square", volume = 1 }) {
  if (!audio) return;
  const start = audio.currentTime + at;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (to !== freq) osc.frequency.exponentialRampToValueAtTime(to, start + duration);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(VOLUME * volume, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain).connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

// A burst of white noise: the bang of a wall breaking or the car crashing.
function noise({ duration = 0.3, volume = 1 }) {
  if (!audio) return;
  const length = Math.floor(audio.sampleRate * duration);
  const buffer = audio.createBuffer(1, length, audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) samples[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  const gain = audio.createGain();
  source.buffer = buffer;
  const start = audio.currentTime;
  gain.gain.setValueAtTime(VOLUME * volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  source.connect(gain).connect(audio.destination);
  source.start(start);
}

const sfx = {
  // Lane change: a short, quiet blip.
  steer: () => tone({ freq: 880, to: 660, duration: 0.05, volume: 0.5 }),
  // Right wall: a crunch plus a rising chirp.
  smash: () => {
    noise({ duration: 0.12, volume: 0.6 });
    tone({ freq: 660, duration: 0.07 });
    tone({ freq: 990, at: 0.07, duration: 0.1 });
  },
  // Whole sentence driven through: three quick notes up.
  sentence: () => [784, 988, 1175].forEach((freq, i) => tone({ freq, at: 0.2 + i * 0.08, duration: 0.09 })),
  // Finish line: a rising arpeggio with a held top note.
  win: () => {
    [523, 659, 784, 1047].forEach((freq, i) => tone({ freq, at: i * 0.1, duration: 0.12 }));
    tone({ freq: 1568, at: 0.42, duration: 0.45, type: "triangle" });
  },
  // Wrong wall: a bang and a descending buzz.
  crash: () => {
    noise({ duration: 0.45, volume: 1.2 });
    tone({ freq: 392, to: 98, duration: 0.6, type: "sawtooth", volume: 0.8 });
    tone({ freq: 196, to: 55, at: 0.05, duration: 0.6, type: "square", volume: 0.5 });
  },
};

// --- Course -----------------------------------------------------------------
//
// The course is a list of rows at increasing distances `d` along the road:
// road markings and rows of walls, then the finish line. It is built once per
// run from the sentences that are still left.

// Sentences already driven through correctly. They are not asked again until
// the whole set is finished (kept for this visit only).
const completed = new Set();
// Sentences the car has started, right or wrong.
const tried = new Set();

// The first INTRO sentences in task2.json are the simplest and always open a
// run, in file order. Once tried, they join the rest: anything left after a
// crash, the crashed sentence included, comes in random order.
const INTRO = 3;

function runOrder() {
  const left = SENTENCES.filter((s) => !completed.has(s.id));
  const intro = SENTENCES.slice(0, INTRO).filter((s) => !completed.has(s.id) && !tried.has(s.id));
  return [...intro, ...shuffle(left.filter((s) => !intro.includes(s)))];
}

let course = [];
let finishD = 0;
// Where each sentence ends: a yellow line across the road, half-way between
// its last word and the next sentence (or the finish line).
let sentenceEnds = [];

// Lanes for a row of walls: three words take a lane each; with two words one
// of them, picked at random, takes two neighbouring lanes.
function laneLayout(options) {
  if (options.length >= LANES) return shuffle(options).slice(0, LANES);
  const [a, b] = shuffle(options);
  return Math.random() < 0.5 ? [a, a, b] : [a, b, b];
}

function buildCourse(sentences) {
  course = [];
  sentenceEnds = [];
  let d = START_D;
  for (const sentence of sentences) {
    sentence.parts.forEach((options, i) => {
      const row = {
        d,
        sentence,
        first: i === 0,
        last: i === sentence.parts.length - 1,
        correct: options[0],
      };
      if (options.length === 1) course.push({ ...row, kind: "mark" });
      else course.push({ ...row, kind: "wall", lanes: laneLayout(options) });
      d += ROW_GAP;
    });
    // d is one ROW_GAP past the last word here.
    sentenceEnds.push(d - ROW_GAP + SENTENCE_GAP / 2);
    d += SENTENCE_GAP - ROW_GAP;
  }
  finishD = d;
}

// --- State ------------------------------------------------------------------

let state = "idle"; // idle | running | finishing | over
let travelled = 0;
let speed = SPEED;
let lane = 1;
let next = 0; // index of the next row the car will reach
let line = []; // words of the current sentence driven so far
let lastTime = 0;
let frame = 0;

// --- Markup -----------------------------------------------------------------

function App() {
  return `
    ${Header({ backHref: "/state/#task2" })}
    <main>
      <section class="mx-auto max-w-3xl space-y-4 px-4 py-10 leading-relaxed">
        <h1 class="text-3xl font-bold">To be Racer 🏎</h1>
        <p>
          Собери предложение на ходу. Выбирай правильную форму 'to be'. Ошибёшься — врежешься.
        </p>
      </section>
      <section class="race-theme bg-base-200 px-4 py-10">
        <div class="mx-auto flex w-full max-w-md flex-col items-center gap-4">
          <div class="flex w-full items-center justify-between font-mono text-sm">
            <span>SCORE: <span id="score">0 / ${SENTENCES.length}</span></span>
          </div>
          <p id="line" class="retro-line w-full rounded-box px-4 py-2 text-center font-mono text-lg uppercase" aria-live="polite">…</p>
          <div id="game" class="retro-game race-game relative h-[26rem] w-full overflow-hidden rounded-box">
            <div id="lanes" class="race-lanes absolute inset-0"></div>
            <div id="world" class="absolute inset-x-0 top-0"></div>
            <img id="car" src="${carUrl}" alt="" width="${CAR_W}" height="${CAR_H}"
              class="race-car absolute" style="bottom:${CAR_BOTTOM}px;width:${CAR_W}px;height:${CAR_H}px" />
            <div id="overlay" class="retro-overlay absolute inset-0 flex flex-col items-center justify-center gap-4 p-6 text-center" aria-live="polite">
              <img src="${carFrontUrl}" alt="" width="672" height="378" class="w-56 max-w-full" />
              <p class="retro-title text-2xl">TO BE RACER</p>
              <p class="text-sm opacity-80">← → или кнопки внизу</p>
              <button type="button" id="start" class="btn btn-secondary btn-lg font-mono">START</button>
            </div>
          </div>
          <div class="grid w-full grid-cols-2 gap-3">
            <button type="button" id="left" class="retro-key" aria-label="Влево">◀</button>
            <button type="button" id="right" class="retro-key" aria-label="Вправо">▶</button>
          </div>
        </div>
      </section>
    </main>
  `;
}

// --- Rendering --------------------------------------------------------------

const $ = (selector) => document.querySelector(selector);

// Rows sit in the world at `top: -d`; the world is shifted down as the car
// travels, so a row reaches the car's nose exactly when travelled === d.
function Row(row, index) {
  if (row.kind === "mark") {
    // Long phrases get a smaller font so they stay on one line.
    const long = row.correct.length > 16 ? " is-long" : "";
    return `<div class="race-mark${long} absolute inset-x-0" style="top:${-row.d}px">${escapeHtml(row.correct)}</div>`;
  }
  // Neighbouring lanes with the same word become one wide wall.
  let html = "";
  for (let from = 0; from < LANES; ) {
    let to = from;
    while (to + 1 < LANES && row.lanes[to + 1] === row.lanes[from]) to++;
    const span = to - from + 1;
    html += `<div class="race-wall absolute" data-row="${index}" data-from="${from}" data-to="${to}"
      style="top:${-row.d}px;left:calc(${from * LANE_W}% + 6px);width:calc(${span * LANE_W}% - 12px)">${escapeHtml(row.lanes[from])}</div>`;
    from = to + 1;
  }
  return html;
}

function drawCourse() {
  $("#world").innerHTML =
    course.map(Row).join("") +
    sentenceEnds.map((d) => `<div class="race-stop absolute inset-x-0" style="top:${-d}px"></div>`).join("") +
    `<div class="race-finish absolute inset-x-0" style="top:${-finishD}px"></div>`;
}

function carFront() {
  return $("#game").clientHeight - CAR_BOTTOM - CAR_H;
}

function draw() {
  $("#world").style.transform = `translateY(${carFront() + travelled}px)`;
  $("#lanes").style.setProperty("--scroll", `${travelled}px`);
  $("#car").style.left = `calc(${(lane + 0.5) * LANE_W}% - ${CAR_W / 2}px)`;
  $("#score").textContent = `${completed.size} / ${SENTENCES.length}`;
  $("#line").textContent = line.length ? `${line.join(" ")} …` : "…";
}

function wallsOf(index) {
  return [...$("#world").querySelectorAll(`.race-wall[data-row="${index}"]`)];
}

// --- Game loop --------------------------------------------------------------

function tick(now) {
  if (state !== "running" && state !== "finishing") return;
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  travelled += speed * dt;

  while (state === "running" && next < course.length && travelled >= course[next].d) {
    reach(course[next], next);
    next += 1;
  }
  if (state === "over") return;

  if (state === "running" && travelled >= finishD) {
    state = "finishing";
    sfx.win();
  }
  draw();
  if (state === "finishing" && travelled >= finishD + FINISH_ROLL) return win();
  frame = requestAnimationFrame(tick);
}

// The car's nose has reached a row.
function reach(row, index) {
  if (row.kind === "wall") {
    const hit = row.lanes[lane];
    const walls = wallsOf(index);
    const correctWall = walls.find((el) => row.lanes[el.dataset.from] === row.correct);
    if (hit !== row.correct) {
      const hitWall = walls.find((el) => lane >= el.dataset.from && lane <= el.dataset.to);
      hitWall?.classList.add("is-wrong");
      correctWall?.classList.add("is-right");
      return crash(row.sentence);
    }
    correctWall?.classList.add("is-broken");
    sfx.smash();
  }
  // First word of a sentence: start a fresh line.
  if (row.first) {
    line = [];
    tried.add(row.sentence.id);
  }
  line.push(row.correct);
  if (row.last) {
    completed.add(row.sentence.id);
    speed += SPEED_STEP;
    sfx.sentence();
  }
}

function move(dir) {
  if (state !== "running" && state !== "finishing") return;
  const to = Math.max(0, Math.min(LANES - 1, lane + dir));
  if (to === lane) return;
  lane = to;
  sfx.steer();
  draw();
}

// Crashes since the set was last started from scratch, shown at the finish.
let crashes = 0;

// "раз" / "раза" after a number: 1, 21 раз; 2–4, 22–24 раза; 5–20, 11–14 раз.
function times(n) {
  const tens = n % 100;
  const last = n % 10;
  return tens < 12 || tens > 14 ? (last >= 2 && last <= 4 ? "раза" : "раз") : "раз";
}

function crashSummary() {
  if (crashes === 0) return "Ни одной ошибки!";
  if (crashes <= 5) return `Ты врезался всего ${crashes} ${times(crashes)}`;
  return `Ты врезался ${crashes} ${times(crashes)}! Может, ещё заезд?`;
}

function start() {
  cancelAnimationFrame(frame);
  // Everything done: a new run starts the whole set again.
  if (completed.size === SENTENCES.length) {
    completed.clear();
    tried.clear();
    crashes = 0;
  }
  buildCourse(runOrder());
  drawCourse();
  travelled = 0;
  speed = SPEED;
  lane = 1;
  next = 0;
  line = [];
  state = "running";
  $("#car").classList.remove("is-crashed");
  $("#overlay").classList.add("hidden");
  lastTime = performance.now();
  draw();
  frame = requestAnimationFrame(tick);
}

function showOverlay(html) {
  const overlay = $("#overlay");
  overlay.innerHTML = html;
  overlay.classList.remove("hidden");
}

function crash(sentence) {
  crashes += 1;
  track.fail(TASK);
  sfx.crash();
  state = "over";
  cancelAnimationFrame(frame);
  draw();
  $("#car").classList.add("is-crashed");
  // Let the crash play out on screen before covering it.
  setTimeout(() => {
    showOverlay(`
      <p class="retro-title text-2xl">CRASH</p>
      <p class="text-sm opacity-80">Правильно:</p>
      <div class="space-y-1">
        <p class="font-mono text-xl uppercase">${escapeHtml(correctSentence(sentence))}</p>
        <p class="text-sm opacity-80">${escapeHtml(sentence.translation)}</p>
      </div>
      ${
        // A note on why this form is right, when the sentence has one;
        // otherwise the score.
        sentence.comment
          ? `<p class="font-bold"><span aria-hidden="true">☝️ </span>${escapeHtml(sentence.comment)}</p>`
          : `<p class="font-mono text-lg">SCORE: ${completed.size} / ${SENTENCES.length}</p>`
      }
      <button type="button" id="start" class="btn btn-secondary btn-lg font-mono">CONTINUE</button>
    `);
  }, 700);
}

function win() {
  state = "over";
  cancelAnimationFrame(frame);
  // Crashes are counted over the whole set, CONTINUEs included.
  track.complete(TASK, { score: completed.size, max: SENTENCES.length, mistakes: crashes });
  showOverlay(`
    <p class="retro-title text-2xl">FINISH</p>
    <p class="text-sm opacity-80">Все предложения пройдены</p>
    <p class="text-lg font-semibold">${crashSummary()}</p>
    <p class="font-mono text-lg">SCORE: ${completed.size} / ${SENTENCES.length}</p>
    <button type="button" id="start" class="btn btn-secondary btn-lg font-mono">PLAY AGAIN</button>
  `);
}

// --- Wiring -----------------------------------------------------------------

document.querySelector("#app").innerHTML = App();
draw();
track.start(TASK);

document.querySelector("#app").addEventListener("click", (event) => {
  if (event.target.closest("#start")) {
    unlockAudio();
    return start();
  }
  if (event.target.closest("#left")) return move(-1);
  if (event.target.closest("#right")) return move(1);
});

document.addEventListener("keydown", (event) => {
  if (event.key === "ArrowLeft") {
    event.preventDefault();
    move(-1);
  } else if (event.key === "ArrowRight") {
    event.preventDefault();
    move(1);
  }
});
