// World generation: a seeded mountain pass of nine connected regions (3x3),
// one quest per seed, a true clue, gear that gates danger, and a changed
// pass on the way back. Pure data + rules; rendering lives in render.js.
import { makeRng, key, dist } from "./rng.js";

export const W = 78, H = 30;
export const REGION_NAMES = [
  "The Wind Teeth", "Scree Cathedral", "Summit of Bells",
  "Mosslight Hollow", "Pilgrim's Rest", "Ember Vent",
  "Pinefall Steps", "Goatbell Meadow", "Frozen Tarn",
];
export const QUESTS = {
  relic: { title: "Recover the Bellheart Relic", verb: "recover" },
  curse: { title: "Break the Pass Curse", verb: "break" },
  beast: { title: "Drive Out the Pass Beast", verb: "drive out" },
};
export const GEAR = {
  rope:    { glyph: "r", name: "climbing rope",  use: "cross chasms ( ~ ) safely" },
  lantern: { glyph: "l", name: "storm lantern",  use: "see in the dark hollow; beasts shy from it" },
  boots:   { glyph: "b", name: "iron crampons",  use: "walk ice ( = ) without slipping" },
  cloak:   { glyph: "c", name: "ember cloak",    use: "cross ember vents ( ^ ) unburned" },
  bell:    { glyph: "o", name: "hand bell",      use: "ring (R) to scatter beasts / break the curse" },
  ration:  { glyph: "%", name: "trail ration",   use: "eat (e) to heal 6" },
};
const FOES = [
  { glyph: "w", name: "ridge wolf", hp: 6, atk: 2, shy: true },
  { glyph: "g", name: "scree goblin", hp: 5, atk: 2, shy: false },
  { glyph: "s", name: "snow wraith", hp: 8, atk: 3, shy: true },
  { glyph: "t", name: "pass troll", hp: 14, atk: 4, shy: false },
];

export function generate(seed) {
  seed = Math.trunc(seed) || 7; // ?seed=7.5 or NaN must not break quest lookup
  const rng = makeRng(seed * 2654435761 + 97);
  const questKind = ["relic", "curse", "beast"][Math.abs(seed) % 3];
  // terrain grid: each region is 26x10, themed by its index
  const grid = [];
  for (let y = 0; y < H; y++) {
    const row = [];
    for (let x = 0; x < W; x++) {
      const region = Math.floor(y / 10) * 3 + Math.floor(x / 26);
      row.push(terrainFor(rng, region, x, y));
    }
    grid.push(row);
  }
  // carve a guaranteed winding path from start (bottom-left region) to summit
  const start = { x: 4, y: 26 };
  const summit = { x: 66, y: 4 };
  carvePath(rng, grid, start, summit);
  // region gateways: label stones at region centres on the path side
  const state = {
    seed, questKind, grid, turn: 0, over: false, won: false, rations: 0, bellReadyAt: 0,
    player: { x: start.x, y: start.y, hp: 26, maxHp: 26, gear: new Set(), atk: 3 },
    foes: [], items: [], log: [], visited: new Set([regionOf(start.x, start.y)]),
    clueFound: false, objectiveDone: false, changed: false, kills: 0, steps: 0,
    summit, start,
  };
  placeQuest(rng, state);
  placeGear(rng, state);
  placeFoes(rng, state);
  log(state, `The mountain calls. Quest: ${QUESTS[questKind].title}.`);
  log(state, "Find the true clue ( ? ), gather gear, reach the Summit of Bells (top-right), then return to the trailhead ( < ).");
  return state;
}

export const regionOf = (x, y) => Math.floor(y / 10) * 3 + Math.floor(x / 26);

function terrainFor(rng, region, x, y) {
  const r = rng.next();
  switch (region) {
    case 0: return r < 0.18 ? "#" : r < 0.24 ? "~" : ".";            // wind teeth / chasm
    case 1: return r < 0.16 ? "#" : r < 0.21 ? "~" : ".";            // scree cathedral
    case 2: return r < 0.13 ? "#" : r < 0.19 ? "=" : ".";            // summit of bells
    case 3: return r < 0.20 ? "T" : r < 0.25 ? ":" : ".";            // dark hollow ( : = gloom)
    case 4: return r < 0.06 ? "#" : r < 0.12 ? "," : ".";            // pilgrim's rest
    case 5: return r < 0.15 ? "^" : r < 0.21 ? "#" : ".";            // ember vent
    case 6: return r < 0.15 ? "T" : r < 0.19 ? "#" : ".";            // pinefall (start)
    case 7: return r < 0.12 ? "," : r < 0.16 ? "T" : ".";            // goatbell meadow
    default: return r < 0.30 ? "=" : r < 0.36 ? "#" : ".";           // frozen tarn ice
  }
}

function carvePath(rng, grid, a, b) {
  let { x, y } = a;
  const clear = (cx, cy) => {
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const nx = cx + dx, ny = cy + dy;
      if (nx > 0 && ny > 0 && nx < W - 1 && ny < H - 1 && grid[ny][nx] !== ".") {
        if (dx === 0 && dy === 0) grid[ny][nx] = ".";
        else if (grid[ny][nx] === "#" || grid[ny][nx] === "T") grid[ny][nx] = ",";
      }
    }
  };
  clear(x, y);
  let guard = 0;
  while ((x !== b.x || y !== b.y) && guard++ < 4000) {
    const dx = Math.sign(b.x - x), dy = Math.sign(b.y - y);
    if (dx && dy) { if (rng.chance(0.62)) x += dx; else y += dy; }
    else if (dx) x += dx; else y += dy;
    if (rng.chance(0.18)) y = Math.max(1, Math.min(H - 2, y + rng.pick([-1, 1])));
    clear(x, y);
  }
  grid[a.y][a.x] = "<";       // trailhead / exit
  grid[b.y][b.x] = "A";       // summit shrine
}

function freeCell(rng, state, regionWanted) {
  for (let tries = 0; tries < 600; tries++) {
    const x = rng.int(1, W - 2), y = rng.int(1, H - 2);
    if (regionWanted !== undefined && regionOf(x, y) !== regionWanted) continue;
    if (state.grid[y][x] !== "." && state.grid[y][x] !== ",") continue;
    if (dist({ x, y }, state.player) < 6) continue;
    if (state.items.some(i => i.x === x && i.y === y)) continue;
    if (state.foes.some(f => f.x === x && f.y === y)) continue;
    if (state.objective && state.objective.x === x && state.objective.y === y) continue;
    return { x, y };
  }
  // Deterministic fallback: first open, unoccupied cell — never a wall,
  // never stacked on an item or foe (the old fixed cell could be either).
  for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
    const t = state.grid[y][x];
    if (t !== "." && t !== ",") continue;
    if (state.items.some(i => i.x === x && i.y === y)) continue;
    if (state.foes.some(f => f.x === x && f.y === y)) continue;
    return { x, y };
  }
  return { x: state.start.x, y: state.start.y };
}

function placeQuest(rng, state) {
  // objective near the summit; clue in the middle regions; both always true.
  const obj = freeCell(rng, state, 2);
  state.objective = { ...obj, kind: state.questKind };
  const clueRegion = rng.pick([3, 4, 5]);
  const clue = freeCell(rng, state, clueRegion);
  state.items.push({ ...clue, kind: "clue" });
  const hints = {
    relic: "Clue (carved true): the Bellheart rests by the Summit shrine ( * ). Take it, then the pass will turn — come back down a changed mountain.",
    curse: "Clue (carved true): the curse-knot ( * ) by the Summit shrine breaks only to a rung hand bell (find o, press R beside it). Then return.",
    beast: "Clue (carved true): the Pass Beast ( B ) lairs by the Summit shrine. It fears bell-song and lantern-light; wound it, ring (R), and it will flee the pass.",
  };
  state.clueText = hints[state.questKind];
}

function placeGear(rng, state) {
  // gear is scattered so each hazard region is safer with its counter-item,
  // and the bell (quest tool for curse/beast) sits mid-pass.
  const spots = [
    ["rope", 7], ["lantern", 6], ["boots", 7], ["cloak", 4], ["bell", 4],
    ["ration", 7], ["ration", 4], ["ration", 5],
  ];
  for (const [kind, region] of spots) {
    const c = freeCell(rng, state, region);
    state.items.push({ ...c, kind });
  }
}

function placeFoes(rng, state) {
  const count = 12;
  for (let i = 0; i < count; i++) {
    const region = rng.int(0, 8);
    if (region === 6) continue; // start region stays gentle
    const c = freeCell(rng, state, region);
    const tier = region < 3 ? 2 : region < 6 ? 1 : 0;
    const base = FOES[Math.min(FOES.length - 1, tier + (rng.chance(0.25) ? 1 : 0))];
    state.foes.push({ ...c, ...base, maxHp: base.hp, intent: "prowl", id: i });
  }
  if (state.questKind === "beast") {
    // Lair beside the objective, but on a cell the Beast can actually
    // stand on: objective+2 was rock or pine on a few percent of seeds,
    // leaving the boss embedded in a wall.
    const lair = [[2, 0], [-2, 0], [0, 2], [0, -2], [1, 0], [-1, 0], [0, 1], [0, -1],
                  [2, 2], [-2, -2], [3, 0], [-3, 0]]
      .map(([dx, dy]) => ({ x: state.objective.x + dx, y: state.objective.y + dy }))
      .find(c => c.x > 0 && c.y > 0 && c.x < W - 1 && c.y < H - 1 &&
        state.grid[c.y][c.x] !== "#" && state.grid[c.y][c.x] !== "T" &&
        !state.items.some(i => i.x === c.x && i.y === c.y) &&
        !state.foes.some(f => f.x === c.x && f.y === c.y))
      ?? freeCell(rng, state, 2);
    state.foes.push({ ...lair, glyph: "B",
      name: "the Pass Beast", hp: 16, maxHp: 16, atk: 4, shy: true, intent: "prowl", id: 99, boss: true });
  }
}

export function log(state, msg) {
  state.log.push(msg);
  if (state.log.length > 60) state.log.splice(0, state.log.length - 60);
}

// Is there still a walkable way from a to b (hazards count as walkable —
// they cost HP, not the run; only rock and pine truly block)?
function pathExists(state, a, b) {
  const seen = new Set([key(a.x, a.y)]);
  const queue = [[a.x, a.y]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    if (x === b.x && y === b.y) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      if (nx < 0 || ny < 0 || nx >= W || ny >= H || seen.has(k)) continue;
      const t = state.grid[ny][nx];
      if (t === "#" || t === "T") continue;
      seen.add(k); queue.push([nx, ny]);
    }
  }
  return false;
}

// The pass changes once the objective is done: rockfall, storm, new foes.
export function changePass(state) {
  if (state.changed) return;
  state.changed = true;
  const rng = makeRng(state.seed * 40503 + 12345);
  let falls = 0;
  for (let i = 0; i < 90 && falls < 26; i++) {
    const x = rng.int(1, W - 2), y = rng.int(1, H - 2);
    if (state.grid[y][x] === "." && dist({ x, y }, state.player) > 4 &&
        dist({ x, y }, state.start) > 3) {
      const rock = rng.chance(0.6) ? "#" : "~";
      state.grid[y][x] = rock;
      // The changed pass must stay hard, not impossible: a fall that
      // seals the only way back to the trailhead does not land.
      if (rock === "#" && !pathExists(state, state.player, state.start)) {
        state.grid[y][x] = ".";
        continue;
      }
      falls++;
    }
  }
  for (let i = 0; i < 5; i++) {
    const c = freeCell(rng, state, rng.int(0, 8));
    const base = FOES[rng.int(1, 3)];
    state.foes.push({ ...c, ...base, maxHp: base.hp, intent: "hunt", id: 100 + i });
  }
  log(state, "The mountain answers: rockfall seals old paths, a storm rises, and things hunt the way back!");
}
export { key };
