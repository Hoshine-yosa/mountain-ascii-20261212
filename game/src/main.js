// Browser entry: keyboard turns, seed from ?seed=, screenshot poses from
// ?shot=start|play|end (deterministic scripted play, used for screenshots).
import { generate } from "./world.js";
import { act } from "./rules.js";
import { frameLines, PALETTE } from "./render.js";
import { pose } from "./pose.js";

const params = new URLSearchParams(location.search);
let seed = Math.trunc(Number(params.get("seed") ?? 7)) || 7;
let state = generate(seed);

const screen = document.getElementById("screen");
const seedLabel = document.getElementById("seed-label");
const srStatus = document.getElementById("sr-status");

function draw() {
  seedLabel.textContent = `seed ${seed}`;
  const frag = document.createDocumentFragment();
  for (const cells of frameLines(state)) {
    let run = "", runFg = null;
    const flush = () => {
      if (!run) return;
      const span = document.createElement("span");
      span.style.color = runFg;
      span.textContent = run;
      frag.appendChild(span);
      run = "";
    };
    for (const c of cells) {
      if (c.fg !== runFg) { flush(); runFg = c.fg; }
      run += c.ch;
    }
    flush();
    frag.appendChild(document.createTextNode("\n"));
  }
  screen.replaceChildren(frag);
  document.body.style.background = PALETTE.bg;
  // Screen readers get the latest event and vitals, not the whole grid.
  if (srStatus) {
    srStatus.textContent =
      `${state.log[state.log.length - 1] ?? ""} HP ${state.player.hp}/${state.player.maxHp}, turn ${state.turn}.`;
  }
}

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};
function handleKey(keyName) {
  if (state.over && (keyName === "Enter" || keyName === "N")) return newRun(seed + 1);
  if (keyName === "N") return newRun(seed + 1);
  if (MOVES[keyName]) {
    const [dx, dy] = MOVES[keyName];
    act(state, { type: "move", dx, dy });
  } else if (keyName === "S") act(state, { type: "shove" });
  else if (keyName === "." || keyName === " ") act(state, { type: "wait" });
  else if (keyName === "R" || keyName === "r") act(state, { type: "ring" });
  else if (keyName === "e") act(state, { type: "eat" });
  else return;
  draw();
}
function newRun(nextSeed) {
  seed = nextSeed;
  state = generate(seed);
  draw();
}
addEventListener("keydown", (ev) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", " "].includes(ev.key)) ev.preventDefault();
  handleKey(ev.key);
});
document.getElementById("new-run").addEventListener("click", () => newRun(seed + 1));
for (const btn of document.querySelectorAll("[data-key]")) {
  btn.addEventListener("click", () => handleKey(btn.dataset.key));
}

const shot = params.get("shot");
if (shot) state = pose(shot, seed);
draw();
