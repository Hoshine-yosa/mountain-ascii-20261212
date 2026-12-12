// Rendering: build a coloured character grid (map + HUD + log) that both
// the browser page and the screenshot tool draw, so shots show the real game.
import { W, H, GEAR, QUESTS, REGION_NAMES, regionOf } from "./world.js";
import { outcome } from "./rules.js";

export const PALETTE = {
  bg: "#101826", panel: "#16233a", ink: "#e8eef7", dim: "#8fa3bf",
  player: "#ffd75e", foe: "#ff7a6b", boss: "#ff3b6b", item: "#7ee2a8",
  clue: "#6be2ff", objective: "#ff9df5", rock: "#5b6b84", pine: "#3f9e63",
  ice: "#a8dcff", ember: "#ff8a3d", chasm: "#3d5a99", gloom: "#46506e",
  grass: "#9ed08a", shrine: "#ffe9a8", warn: "#ffb35e",
};
const TERRAIN_STYLE = {
  "#": ["#", PALETTE.rock], "T": ["T", PALETTE.pine], ".": [".", "#33415e"],
  ",": [",", PALETTE.grass], "~": ["~", PALETTE.chasm], "=": ["=", PALETTE.ice],
  "^": ["^", PALETTE.ember], ":": [":", PALETTE.gloom],
  "<": ["<", PALETTE.shrine], "A": ["A", PALETTE.shrine],
};

export function frameLines(state) {
  const p = state.player;
  const lines = []; // each: [{ch, fg}]
  const push = (cells) => lines.push(cells);
  const text = (s, fg = PALETTE.ink) => [...s].map(ch => ({ ch, fg }));
  const pad = (cells, n) => { const c = cells.slice(0, n); while (c.length < n) c.push({ ch: " ", fg: PALETTE.ink }); return c; };

  push(pad(text(` WHEN THE MOUNTAIN CALLS   seed ${state.seed}   turn ${state.turn}` +
    (state.changed ? "   *** THE PASS HAS CHANGED ***" : ""), PALETTE.shrine), W));
  const hpBar = "#".repeat(Math.max(0, Math.round(p.hp / p.maxHp * 14))).padEnd(14, "-");
  push(pad(text(` HP [${hpBar}] ${p.hp}/${p.maxHp}   ${REGION_NAMES[regionOf(p.x, p.y)]}   regions ${state.visited.size}/9`, PALETTE.ink), W));
  const gearList = [...p.gear].map(g => `${GEAR[g].glyph}:${GEAR[g].name}`).join("  ") || "(no gear yet — find rope/lantern/boots/cloak/bell)";
  push(pad(text(` Gear: ${gearList}`, PALETTE.item), W));
  const questState = state.objectiveDone ? "DONE — return to trailhead < (bottom-left)"
    : state.clueFound ? "clue known — objective * by the Summit shrine (top-right)"
    : "find the true clue ? in the middle regions";
  push(pad(text(` Quest: ${QUESTS[state.questKind].title} — ${questState}`, PALETTE.clue), W));

  // Index items/foes once per frame instead of scanning both lists for
  // every one of the 78x30 cells.
  const itemByCell = new Map(state.items.map(i => [i.x + "," + i.y, i]));
  const foeByCell = new Map();
  for (const f of state.foes) if (f.hp > 0 && !foeByCell.has(f.x + "," + f.y)) foeByCell.set(f.x + "," + f.y, f);
  for (let y = 0; y < H; y++) {
    const cells = [];
    for (let x = 0; x < W; x++) {
      let [ch, fg] = TERRAIN_STYLE[state.grid[y][x]] ?? [state.grid[y][x], PALETTE.dim];
      const item = itemByCell.get(x + "," + y);
      if (item) {
        if (item.kind === "clue") { ch = "?"; fg = PALETTE.clue; }
        else { ch = GEAR[item.kind].glyph; fg = PALETTE.item; }
      }
      if (!state.objectiveDone && state.objective.x === x && state.objective.y === y) {
        ch = "*"; fg = PALETTE.objective;
      }
      const foe = foeByCell.get(x + "," + y);
      if (foe) {
        ch = foe.glyph;
        fg = foe.boss ? PALETTE.boss : foe.intent === "windup" ? PALETTE.warn : PALETTE.foe;
        if (foe.intent === "windup") ch = foe.glyph.toUpperCase();
      }
      if (p.x === x && p.y === y) { ch = "@"; fg = PALETTE.player; }
      cells.push({ ch, fg });
    }
    push(cells);
  }
  // foe intent readout: the tactical heart of an ordinary encounter
  const near = state.foes.filter(f => f.hp > 0 && Math.abs(f.x - p.x) + Math.abs(f.y - p.y) <= 6)
    .sort((a, b) => (Math.abs(a.x - p.x) + Math.abs(a.y - p.y)) - (Math.abs(b.x - p.x) + Math.abs(b.y - p.y)))
    .slice(0, 3);
  const intentText = near.length
    ? near.map(f => `${f.glyph} ${f.name} hp${f.hp} [${f.intent}${f.intent === "windup" ? " — strike/shove/brace/move!" : ""}]`).join("   ")
    : "no foes near — the wind, the bells, your breath";
  push(pad(text(" " + intentText, near.some(f => f.intent === "windup") ? PALETTE.warn : PALETTE.dim), W));
  for (const msg of state.log.slice(-4)) push(pad(text(" " + msg.slice(0, W - 2), PALETTE.ink), W));
  if (state.over) {
    push(pad(text(" " + outcome(state).slice(0, W - 2), state.won ? PALETTE.item : PALETTE.boss), W));
    push(pad(text(" Press Enter / click New Run for another seed.", PALETTE.dim), W));
  } else {
    push(pad(text(" Move: arrows/WASD/hjkl (bump = strike)  S shove  . wait/brace  R ring bell  e eat ration  N new seed", PALETTE.dim), W));
    push(pad(text(" Hazards: ~ chasm needs rope   = ice needs crampons   ^ embers need cloak   : gloom needs lantern", PALETTE.dim), W));
  }
  return lines;
}

export function frameText(state) {
  return frameLines(state).map(cells => cells.map(c => c.ch).join("")).join("\n");
}
