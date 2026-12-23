import "../src/style.css";
import { Header } from "../src/components/header.js";
import { track } from "../src/lib/track.js";
import states from "../src/data/state/task1.json";

// Progress id of this task (src/data/tasks.json).
const TASK = "state-task3";

// State illustrations from task 1, keyed by file name (e.g. "swamped.png").
const imageModules = import.meta.glob("../src/img/state/task1/*.png", {
  eager: true,
  import: "default",
});
const imageByFile = Object.fromEntries(
  Object.entries(imageModules).map(([path, url]) => [path.split("/").pop(), url]),
);

// --- Blocks -----------------------------------------------------------------
//
// Four CSS 3D blocks spell a sentence: time, subject, to be, state. The first
// two are dealt at random and locked; the user turns the last two, which snap
// so one face looks straight at the viewer, upright.

// Fisher–Yates shuffle (returns a new array).
function shuffle(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const pick = (list) => list[Math.floor(Math.random() * list.length)];

// --- The task ---------------------------------------------------------------
//
// Time + subject + picture → the form of to be and the state word.
// Today + She + (swamped picture) → "Today she is swamped".

const TENSES = ["Today", "Yesterday", "Tomorrow"];
const SUBJECTS = ["I", "You", "He", "She", "We", "They"];

function formOfBe(tense, subject) {
  if (tense === "Tomorrow") return "will be";
  const plural = ["You", "We", "They"].includes(subject);
  if (tense === "Today") return subject === "I" ? "am" : plural ? "are" : "is";
  return plural ? "were" : "was"; // Yesterday: I / he / she was
}

// The current round, dealt by deal(): the time, the subject, the state and
// the four words the front faces should read.
let task = null;

// One run is ROUNDS sentences. The states come off a shuffled deck, so none
// repeats within a run (there are nine, one more than needed).
const ROUNDS = 8;
let round = 0; // the round on the blocks now, 1-based; 0 before the first
let solved = 0; // rounds answered right so far
let deck = [];
// Wrong checks in this run, and whether its finish has been reported.
let mistakes = 0;
let reported = false;

// States whose pictures look too much alike to tell apart. When the answer
// is one of a group, the others in it are kept off the drum, so the picture
// never fits two of its words.
const LOOKALIKES = [["confused", "lost", "overwhelmed"]];

const groupOf = (word) => LOOKALIKES.find((group) => group.includes(word)) ?? [word];

function makeTask(state) {
  const tense = pick(TENSES);
  const subject = pick(SUBJECTS);
  const stateWord = state.word.toLowerCase();
  return {
    tense,
    subject,
    state,
    // The drum: the right state plus three others, in random order, none of
    // them a lookalike of the right one.
    stateWords: shuffle([
      stateWord,
      ...shuffle(states.filter((s) => !groupOf(stateWord).includes(s.word.toLowerCase())))
        .slice(0, 3)
        .map((s) => s.word.toLowerCase()),
    ]),
    answer: [tense, subject, formOfBe(tense, subject), stateWord],
  };
}

// The state picture floats inside the last block, its doodles behind it.
function stateImage(state) {
  return `
    <img src="${imageByFile[state.background]}" alt="" class="absolute inset-0 h-full w-full object-contain opacity-80" />
    <img src="${imageByFile[state.image]}" alt="" class="relative h-full w-full object-contain" />`;
}

// `shape`: "cube" (six faces, turns any way), "drum" (wide, four faces, rolls
// up and down) or "prism" (wide, three faces, rolls up and down). `locked`
// blocks are dealt, not turned. `core` floats inside the glass. The drum's
// words and picture are filled in by each deal.
const CUBES = [
  { id: "time", shape: "prism", label: "Когда", locked: true, words: TENSES },
  { id: "subject", shape: "cube", label: "Кто", locked: true, words: SUBJECTS },
  { id: "be", shape: "cube", label: "To be", core: { text: "BE" }, words: ["am", "is", "are", "was", "were", "will be"] },
  { id: "state", shape: "drum", label: "Состояние", core: { picture: true }, words: ["", "", "", ""] },
];

// Degrees of rotation per pixel dragged.
const DRAG_SPEED = 0.5;

// --- 3×3 rotation matrices (CSS conventions: x right, y down, z to viewer) ---

const rad = (deg) => (deg * Math.PI) / 180;

function rotX(deg) {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return [
    [1, 0, 0],
    [0, c, -s],
    [0, s, c],
  ];
}

function rotY(deg) {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return [
    [c, 0, s],
    [0, 1, 0],
    [-s, 0, c],
  ];
}

function multiply(a, b) {
  return a.map((row) => [0, 1, 2].map((j) => row[0] * b[0][j] + row[1] * b[1][j] + row[2] * b[2][j]));
}

const transpose = (m) => [0, 1, 2].map((i) => [0, 1, 2].map((j) => m[j][i]));

// CSS matrix3d() is column-major.
function toCss(m) {
  const [a, b, c] = m;
  return `matrix3d(${a[0]},${b[0]},${c[0]},0,${a[1]},${b[1]},${c[1]},0,${a[2]},${b[2]},${c[2]},0,0,0,0,1)`;
}

// Reads the rotation the browser is showing right now, so a drag that starts
// in the middle of a snap carries on from where the cube actually is.
function fromCss(transform) {
  if (!transform || transform === "none") return null;
  const d = new DOMMatrix(transform);
  return [
    [d.m11, d.m21, d.m31],
    [d.m12, d.m22, d.m32],
    [d.m13, d.m23, d.m33],
  ];
}

// Faces in the order the words are placed on them. `place` is the face's own
// rotation inside the block.
const SHAPES = {
  // The four around the middle first (so a horizontal drag walks through
  // them), then top and bottom.
  cube: [
    { place: rotY(0), css: "rotateY(0deg)" },
    { place: rotY(90), css: "rotateY(90deg)" },
    { place: rotY(180), css: "rotateY(180deg)" },
    { place: rotY(-90), css: "rotateY(-90deg)" },
    { place: rotX(90), css: "rotateX(90deg)" },
    { place: rotX(-90), css: "rotateX(-90deg)" },
  ],
  // Front, top, back, bottom: a downward drag walks through them in order.
  drum: [
    { place: rotX(0), css: "rotateX(0deg)" },
    { place: rotX(90), css: "rotateX(90deg)" },
    { place: rotX(180), css: "rotateX(180deg)" },
    { place: rotX(-90), css: "rotateX(-90deg)" },
  ],
  // Three faces a third of a turn apart, round a triangle.
  prism: [
    { place: rotX(0), css: "rotateX(0deg)" },
    { place: rotX(120), css: "rotateX(120deg)" },
    { place: rotX(240), css: "rotateX(240deg)" },
  ],
};

// How far each face sits from the block's centre. A triangle's sides are
// closer in than a square's: side ÷ (2·√3) instead of side ÷ 2.
const DEPTH = {
  cube: "calc(var(--cube) / 2)",
  drum: "calc(var(--cube) / 2)",
  prism: "calc(var(--cube) * 0.2887)",
};

// The rotation that brings each face to the front, upright: the inverse of the
// face's own placement, so the two cancel out. Values that are meant to be
// 0 or ±1 are rounded: float noise like 6e-17 keeps the text from looking
// crisp. (Not all of them: the prism's 120° turns hold ±0.5 and ±0.866.)
const clean = (v) => (Math.abs(v - Math.round(v)) < 1e-9 ? Math.round(v) : v);
for (const faces of Object.values(SHAPES)) {
  for (const face of faces) face.snap = transpose(face.place).map((row) => row.map(clean));
}
// The prism lies on one face, like a bar of Toblerone, instead of standing on
// an edge: the face being read is tipped back 30°, so the one below it rests
// flat on the "desk". (CSS lowers it to the cubes' floor, see .is-prism.)
for (const face of SHAPES.prism) face.snap = multiply(rotX(30), face.snap).map((row) => row.map(clean));

const facesOf = (index) => SHAPES[CUBES[index].shape];

// A fixed viewing angle on top of each block's own rotation, so more than one
// face is always in sight. Every block is seen from above and to the right.
// Snapping and the answer work on the block's own rotation, unaffected by it.
const TILT = multiply(rotX(-10), rotY(-18));

// The wide blocks' blank ends, which show at that angle: square on the drum,
// triangular on the prism (see .cube-cap). They carry no word, never snap.
const CAPS = [
  { place: rotY(90), css: "rotateY(90deg)", side: "right" },
  { place: rotY(-90), css: "rotateY(-90deg)", side: "left" },
];

// How much a face, under block rotation `m`, points at the viewer (1 = head on).
const facing = (m, face) => multiply(m, face.place)[2][2];

function nearestFace(index, m) {
  const faces = facesOf(index);
  let best = 0;
  faces.forEach((face, i) => {
    if (facing(m, face) > facing(m, faces[best])) best = i;
  });
  return best;
}

// --- State ------------------------------------------------------------------

// Per block: its live rotation and the face index currently snapped to the front.
const cubes = CUBES.map((_, i) => ({ matrix: facesOf(i)[0].snap, face: 0 }));

// True while the blocks spin into a new round; input waits until they land.
let dealing = false;

// The word on the front face of every cube, in order.
function currentWords() {
  return cubes.map((cube, i) => CUBES[i].words[cube.face]);
}

// --- Markup -----------------------------------------------------------------

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function Cube(cube, index) {
  const depth = DEPTH[cube.shape];
  const faces = SHAPES[cube.shape].map(
    (face, i) => `
      <div class="cube-face" data-face="${i}" style="transform:${face.css} translateZ(${depth})">
        <span class="cube-word">${escapeHtml(cube.words[i])}</span>
      </div>`,
  ).join("");
  const caps =
    cube.shape === "cube"
      ? ""
      : CAPS.map(
          (cap) =>
            `<div class="cube-face cube-cap is-${cap.side}" aria-hidden="true" style="transform:${cap.css} translateZ(calc(var(--w) / 2))"></div>`,
        ).join("");
  // Something floating inside the glass: "BE", or the state picture.
  const core = cube.core
    ? cube.core.text
      ? `<div class="cube-core" aria-hidden="true">${escapeHtml(cube.core.text)}</div>`
      : `<div class="cube-core is-picture" role="img"></div>`
    : "";
  // Locked blocks are not focusable; deal() labels them with what they show.
  const access = cube.locked
    ? `aria-label="${escapeHtml(cube.label)}"`
    : `tabindex="0" aria-roledescription="кубик" aria-label="${escapeHtml(cube.label)}"`;
  return `
    <figure class="cube-figure flex flex-col items-center">
      <div class="cube-stage is-${cube.shape}">
        <div class="cube cube-${cube.id}${cube.locked ? " is-locked" : ""}" data-cube="${index}" role="group" ${access}>
          ${faces}${caps}${core}
        </div>
      </div>
    </figure>
  `;
}

function App() {
  return `
    ${Header({ backHref: "/state/#task3" })}
    <main>
      <section class="mx-auto max-w-3xl space-y-4 px-4 py-10 leading-relaxed">
        <h1 class="text-3xl font-bold">Вращай кубик 🎲</h1>
        <p>
          Первые два кубика готовы - проверни остальные и собери предложение. 
        </p>
      </section>
      <section class="bg-base-200 px-4 py-16">
        <div class="mx-auto flex max-w-6xl flex-col items-center gap-8">
          <ol id="progress" class="mb-4 flex items-center gap-2.5" aria-label="Прогресс">
            ${Array.from({ length: ROUNDS }, (_, i) => `<li class="progress-dot" aria-label="Предложение ${i + 1}"></li>`).join("")}
          </ol>
          <!-- Two by two; one row on wide screens. -->
          <div class="cube-row grid grid-cols-2 justify-items-center gap-x-6 gap-y-16 md:gap-x-16 lg:flex lg:gap-x-14">
            ${CUBES.map(Cube).join("")}
          </div>
          <!-- Extra room: the blocks' tilted fronts reach below their boxes. -->
          <div class="mt-10 flex w-full flex-col items-center gap-3">
            <!-- Fixed size, so it does not jump as sentences change length: wide
                 enough for the longest ("Tomorrow they will be overwhelmed") on
                 one line, and tall enough for two lines on a phone. -->
            <p id="readout" class="answer-box flex min-h-[5.5rem] w-full max-w-lg items-center justify-center rounded-box bg-base-100 px-5 py-3 text-center text-xl font-semibold shadow-sm sm:min-h-[3.75rem]"></p>
            <div class="flex flex-wrap items-center justify-center gap-3">
              <button type="button" id="check" class="btn btn-secondary btn-lg">Check</button>
              <button type="button" id="next" class="btn btn-outline btn-secondary btn-lg" disabled>Next →</button>
            </div>
            <p id="verdict" class="min-h-6 text-center font-medium" aria-live="polite"></p>
          </div>
        </div>
      </section>
    </main>
  `;
}

// --- Rendering --------------------------------------------------------------

const cubeEl = (index) => document.querySelector(`.cube[data-cube="${index}"]`);

// One light for all blocks, from above, a little to the left and in front
// (x right, y down, z to viewer). Top faces catch the most of it, fronts a bit
// less, and right sides fall into shadow, the way a real box on a desk looks.
const LIGHT = (() => {
  const v = [-0.25, -0.75, 0.6];
  const len = Math.hypot(...v);
  return v.map((c) => c / len);
})();

// How much light a face catches under rotation `m`: 0 (none) to 1 (head on).
function lit(m, face) {
  const n = multiply(m, face.place); // the face's normal is its third column
  return Math.max(0, n[0][2] * LIGHT[0] + n[1][2] * LIGHT[1] + n[2][2] * LIGHT[2]);
}

// Shades every face by how it sits to the light. `shown` is the rotation as
// drawn, viewing angle included.
function shade(index, shown) {
  cubeEl(index)
    .querySelectorAll(".cube-face")
    .forEach((el, i) => {
      // Word faces come first in the markup, then the end caps.
      const faces = facesOf(index);
      const face = i < faces.length ? faces[i] : CAPS[i - faces.length];
      // Far faces, seen through the glass, get a light, even tint.
      const dark = facing(shown, face) < 0 ? 0.08 : 0.22 * (1 - lit(shown, face)) ** 2;
      el.style.setProperty("--shade", dark.toFixed(3));
    });
}

function render(index, { animate }) {
  const el = cubeEl(index);
  const { matrix, face } = cubes[index];
  el.classList.toggle("is-snapping", animate);
  const shown = multiply(TILT, matrix);
  el.style.transform = toCss(shown);
  // The core turns against the block's own rotation (not the viewing angle),
  // so it stays upright, as the front word does at rest. "BE" also keeps that
  // angle: it leans like the words on the faces. The picture faces the viewer
  // flat, so it is never seen at a slant.
  const core = el.querySelector(".cube-core");
  if (core) {
    const counter = core.classList.contains("is-picture") ? transpose(shown) : transpose(matrix);
    core.style.transform = toCss(counter);
  }
  shade(index, shown);
  el.querySelectorAll(".cube-face:not(.cube-cap)").forEach((f, i) => f.classList.toggle("is-front", i === face));
}

// The sentence as the blocks spell it: "Today she is swamped". Each word gets
// its own span, so the check can mark the wrong ones. Turning a block clears
// the last verdict.
function renderReadout() {
  const words = currentWords().map((word, i) =>
    // After the time word the subject is lower case; "I" keeps its capital.
    i === 1 && word !== "I" ? word.toLowerCase() : word,
  );
  // One wrapper: the box centres with flex, which would drop the spaces
  // between the word spans if they were its direct children.
  const sentence = words
    .map((word, i) => `<span class="answer-word" data-word="${i}">${escapeHtml(word)}</span>`)
    .join(" ");
  document.querySelector("#readout").innerHTML = `<span>${sentence}</span>`;
  clearVerdict();
}

function clearVerdict() {
  document.querySelector("#readout").classList.remove("is-right", "is-wrong");
  document.querySelector("#verdict").textContent = "";
  // "Дальше" opens only on a right answer, and closes again if a block is
  // turned after it.
  const next = document.querySelector("#next");
  next.classList.add("btn-outline");
  next.disabled = true;
}

// Compares the front faces with the answer, word by word. Only the two
// blocks the user turns can be wrong; the dealt ones match by definition.
function check() {
  const words = currentWords();
  const wrong = words.map((word, i) => word.toLowerCase() !== task.answer[i].toLowerCase());
  const right = !wrong.includes(true);
  const readout = document.querySelector("#readout");
  readout.classList.toggle("is-right", right);
  readout.classList.toggle("is-wrong", !right);
  readout.querySelectorAll(".answer-word").forEach((el, i) => el.classList.toggle("is-wrong", wrong[i]));
  const last = round === ROUNDS;
  // A right answer shows only as the green box; screen readers still hear
  // "Верно!" from a hidden line.
  document.querySelector("#verdict").innerHTML = !right
    ? "Не совсем — посмотри на выделенные слова и попробуй ещё."
    : last
      ? `Все ${ROUNDS} предложений собраны! 🏆`
      : `<span class="sr-only">Верно!</span>`;
  if (right) {
    solved = Math.max(solved, round);
    renderProgress();
  } else {
    mistakes += 1;
  }
  if (right && last && !reported) {
    reported = true;
    track.complete(TASK, { score: solved, max: ROUNDS, mistakes });
  }
  // After a right answer, "Next" opens and becomes the main button; after the
  // last one it starts a new run.
  const next = document.querySelector("#next");
  next.classList.toggle("btn-outline", !right);
  next.disabled = !right;
  next.textContent = right && last ? "Start over ↺" : "Next →";
}

// The dots: done ones lit, the current one ringed, the rest clear glass.
function renderProgress() {
  document.querySelectorAll(".progress-dot").forEach((dot, i) => {
    const n = i + 1;
    dot.classList.toggle("is-done", n <= solved);
    dot.classList.toggle("is-current", n === round && n > solved);
    if (n === round) dot.setAttribute("aria-current", "step");
    else dot.removeAttribute("aria-current");
  });
  document.querySelector("#progress").setAttribute("aria-label", `Прогресс: ${solved} из ${ROUNDS}`);
}

function snap(index) {
  const cube = cubes[index];
  cube.face = nearestFace(index, cube.matrix);
  cube.matrix = facesOf(index)[cube.face].snap;
  render(index, { animate: true });
  renderReadout();
}

// Turn a cube about the screen's axes: a horizontal drag spins it left/right,
// a vertical one tips it up/down, whichever way it is currently facing.
function turn(index, dx, dy) {
  const cube = cubes[index];
  // Only a cube spins sideways; the wide blocks just roll up and down.
  const spin = CUBES[index].shape === "cube" ? dx : 0;
  cube.matrix = multiply(multiply(rotY(spin * DRAG_SPEED), rotX(-dy * DRAG_SPEED)), cube.matrix);
  render(index, { animate: false });
}

// --- Input ------------------------------------------------------------------

let drag = null; // { index, x, y, pointerId }

function onPointerDown(event) {
  const el = event.target.closest(".cube");
  if (!el || dealing || el.classList.contains("is-locked")) return;
  const index = Number(el.dataset.cube);
  // Pick the cube up from wherever a snap animation has got it to.
  // The drawn rotation includes the viewing angle; take it back out.
  const shown = fromCss(getComputedStyle(el).transform);
  if (shown) cubes[index].matrix = multiply(transpose(TILT), shown);
  render(index, { animate: false });
  drag = { index, x: event.clientX, y: event.clientY, pointerId: event.pointerId };
  el.setPointerCapture(event.pointerId);
  el.focus({ preventScroll: true });
}

function onPointerMove(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  turn(drag.index, event.clientX - drag.x, event.clientY - drag.y);
  drag.x = event.clientX;
  drag.y = event.clientY;
}

function onPointerUp(event) {
  if (!drag || event.pointerId !== drag.pointerId) return;
  snap(drag.index);
  drag = null;
}

// Arrow keys turn the focused cube a quarter turn, then snap.
const KEY_TURNS = {
  ArrowLeft: [-90, 0],
  ArrowRight: [90, 0],
  ArrowUp: [0, -90],
  ArrowDown: [0, 90],
};

function onKeyDown(event) {
  const el = event.target.closest?.(".cube");
  const step = KEY_TURNS[event.key];
  if (!el || !step || dealing || el.classList.contains("is-locked")) return;
  event.preventDefault();
  const index = Number(el.dataset.cube);
  turn(index, step[0] / DRAG_SPEED, step[1] / DRAG_SPEED);
  snap(index);
}

// --- Dealing a round --------------------------------------------------------
//
// Every block spins a few turns and lands on its new face, one after another
// like reels on a slot machine. The motion is interpolated with quaternions,
// so it is a smooth turn from any position; the extra full turns are added on
// top and come back to nothing at the end.

function toQuat(m) {
  const t = m[0][0] + m[1][1] + m[2][2];
  let w, x, y, z;
  if (t > 0) {
    const s = Math.sqrt(t + 1) * 2;
    [w, x, y, z] = [s / 4, (m[2][1] - m[1][2]) / s, (m[0][2] - m[2][0]) / s, (m[1][0] - m[0][1]) / s];
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(1 + m[0][0] - m[1][1] - m[2][2]) * 2;
    [w, x, y, z] = [(m[2][1] - m[1][2]) / s, s / 4, (m[0][1] + m[1][0]) / s, (m[0][2] + m[2][0]) / s];
  } else if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(1 + m[1][1] - m[0][0] - m[2][2]) * 2;
    [w, x, y, z] = [(m[0][2] - m[2][0]) / s, (m[0][1] + m[1][0]) / s, s / 4, (m[1][2] + m[2][1]) / s];
  } else {
    const s = Math.sqrt(1 + m[2][2] - m[0][0] - m[1][1]) * 2;
    [w, x, y, z] = [(m[1][0] - m[0][1]) / s, (m[0][2] + m[2][0]) / s, (m[1][2] + m[2][1]) / s, s / 4];
  }
  return [w, x, y, z];
}

function fromQuat([w, x, y, z]) {
  return [
    [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y)],
    [2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x)],
    [2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)],
  ];
}

function slerp(a, b, t) {
  let dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  if (dot < 0) {
    b = b.map((v) => -v); // take the short way round
    dot = -dot;
  }
  if (dot > 0.9995) {
    const q = a.map((v, i) => v + (b[i] - v) * t);
    const len = Math.hypot(...q);
    return q.map((v) => v / len);
  }
  const theta = Math.acos(dot);
  const sa = Math.sin((1 - t) * theta) / Math.sin(theta);
  const sb = Math.sin(t * theta) / Math.sin(theta);
  return a.map((v, i) => v * sa + b[i] * sb);
}

const SPIN_MS = 1100; // one block's spin
const SPIN_STAGGER = 160; // delay between neighbouring blocks
const SPIN_TURNS = 2; // extra full turns on the way
const easeOut = (t) => 1 - (1 - t) ** 3;

// Spins block `index` onto face `to`. `midway` runs once it is spinning fast,
// to swap what is on the block where nobody can read it.
function spin(index, to, delay, midway) {
  const cube = cubes[index];
  const from = toQuat(cube.matrix);
  const target = facesOf(index)[to].snap;
  const goal = toQuat(target);
  // Wide blocks roll round their long axis; cubes spin like a top.
  const axis = CUBES[index].shape === "cube" ? rotY : (deg) => rotX(-deg);
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  return new Promise((resolve) => {
    let swapped = false;
    const begin = performance.now() + (reduced ? 0 : delay);
    function frame(now) {
      const t = reduced ? 1 : Math.min(1, Math.max(0, (now - begin) / SPIN_MS));
      if (!swapped && t >= 0.3) {
        swapped = true;
        midway?.();
      }
      const e = easeOut(t);
      cube.matrix = t < 1 ? multiply(axis(360 * SPIN_TURNS * e), fromQuat(slerp(from, goal, e))) : target;
      render(index, { animate: false });
      if (t < 1) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  });
}

// A random face other than `avoid`, so a round never starts already solved.
function otherFace(index, avoid) {
  return pick(facesOf(index).map((_, i) => i).filter((i) => i !== avoid));
}

async function deal() {
  if (dealing) return;
  dealing = true;
  document.querySelector("#check").disabled = true;
  document.querySelector("#next").disabled = true;
  // The old sentence and verdict go while the blocks spin.
  clearVerdict();
  document.querySelector("#readout").textContent = "…";
  // A new run: on first load, and after the last round.
  if (round === 0 || round === ROUNDS) {
    round = 0;
    solved = 0;
    mistakes = 0;
    reported = false;
    deck = shuffle(states);
  }
  round += 1;
  document.querySelector("#next").textContent = "Next →";
  renderProgress();
  task = makeTask(deck.pop());
  const [timeCube, subjectCube, beCube] = CUBES;
  const faces = [
    timeCube.words.indexOf(task.tense),
    subjectCube.words.indexOf(task.subject),
    otherFace(2, beCube.words.indexOf(task.answer[2])),
    otherFace(3, task.stateWords.indexOf(task.answer[3])),
  ];
  // The drum's new words and picture go on while it spins.
  const restock = () => {
    CUBES[3].words = task.stateWords;
    cubeEl(3)
      .querySelectorAll(".cube-face:not(.cube-cap) .cube-word")
      .forEach((el, i) => (el.textContent = task.stateWords[i]));
    const core = cubeEl(3).querySelector(".cube-core");
    core.innerHTML = stateImage(task.state);
    core.setAttribute("aria-label", task.state.translation);
  };
  await Promise.all(faces.map((face, i) => spin(i, face, i * SPIN_STAGGER, i === 3 ? restock : null)));
  faces.forEach((face, i) => (cubes[i].face = face));
  cubes.forEach((_, i) => render(i, { animate: false }));
  cubeEl(0).setAttribute("aria-label", `${timeCube.label}: ${task.tense}`);
  cubeEl(1).setAttribute("aria-label", `${subjectCube.label}: ${task.subject}`);
  renderReadout();
  dealing = false;
  document.querySelector("#check").disabled = false;
}

// --- Wiring -----------------------------------------------------------------

document.querySelector("#app").innerHTML = App();
track.start(TASK);
cubes.forEach((_, i) => render(i, { animate: false }));

const root = document.querySelector("#app");
root.addEventListener("pointerdown", onPointerDown);
root.addEventListener("pointermove", onPointerMove);
root.addEventListener("pointerup", onPointerUp);
root.addEventListener("pointercancel", onPointerUp);
root.addEventListener("keydown", onKeyDown);
document.querySelector("#check").addEventListener("click", check);
document.querySelector("#next").addEventListener("click", deal);
deal();
