// Turn rules: movement with gear-gated hazards, telegraphed foe intents,
// and ordinary encounters with a real tactical choice every turn:
// strike, shove (into hazards / away), wait-and-brace, ring the bell,
// eat a ration, or slip past. Death ends the run with an outcome report.
import { W, H, GEAR, QUESTS, regionOf, REGION_NAMES, log, changePass } from "./world.js";
import { dist } from "./rng.js";

const BLOCKING = new Set(["#", "T"]);

export function foeAt(state, x, y) { return state.foes.find(f => f.hp > 0 && f.x === x && f.y === y); }
export function itemAt(state, x, y) { return state.items.find(i => i.x === x && i.y === y); }

export function outcome(state) {
  const q = QUESTS[state.questKind].title;
  if (state.won) return `SUMMIT SONG — quest complete (${q}). Turns ${state.turn}, foes bested ${state.kills}, HP ${state.player.hp}/${state.player.maxHp}. The pass lets you go.`;
  return `THE MOUNTAIN KEEPS YOU — died on turn ${state.turn} in ${REGION_NAMES[regionOf(state.player.x, state.player.y)]}. Quest: ${q} (${state.objectiveDone ? "objective done, return failed" : "objective not reached"}). Foes bested ${state.kills}.`;
}

function hurt(state, dmg, why) {
  state.player.hp -= dmg;
  log(state, `${why} (-${dmg} HP)`);
  if (state.player.hp <= 0) {
    state.player.hp = 0; state.over = true; state.won = false;
    log(state, outcome(state));
  }
}

function hazardCheck(state, x, y) {
  const t = state.grid[y][x], g = state.player.gear;
  if (t === "~" && !g.has("rope")) { hurt(state, 2, "You scramble across the chasm bare-handed"); return true; }
  if (t === "=" && !g.has("boots")) { hurt(state, 1, "You slip hard on the ice"); return true; }
  if (t === "^" && !g.has("cloak")) { hurt(state, 2, "Ember vents scorch you"); return true; }
  if (t === ":" && !g.has("lantern")) { log(state, "Gloom swallows the path — a lantern would help."); return true; }
  return false;
}

export function act(state, action) {
  if (state.over) return state;
  const p = state.player;
  let spent = true;
  if (action.type === "move") {
    const nx = p.x + action.dx, ny = p.y + action.dy;
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) { log(state, "The pass ends in cloud."); return state; }
    const foe = foeAt(state, nx, ny);
    if (foe) { strike(state, foe); }
    else if (BLOCKING.has(state.grid[ny][nx])) { log(state, "Blocked by rock and pine."); return state; }
    else {
      p.x = nx; p.y = ny; state.steps++;
      hazardCheck(state, nx, ny);
      onEnter(state);
    }
  } else if (action.type === "shove") {
    // shove the nearest adjacent foe one cell away — into a hazard if you aim well
    const foe = state.foes.filter(f => f.hp > 0 && dist(f, p) === 1)
      .sort((a, b) => a.hp - b.hp)[0];
    if (!foe) { log(state, "Nothing adjacent to shove."); return state; }
    const dx = Math.sign(foe.x - p.x), dy = Math.sign(foe.y - p.y);
    const nx = foe.x + dx, ny = foe.y + dy;
    const t = (nx >= 0 && ny >= 0 && nx < W && ny < H) ? state.grid[ny][nx] : "#";
    if (BLOCKING.has(t) || foeAt(state, nx, ny)) {
      foe.hp -= 2; log(state, `You slam the ${foe.name} against the rock (-2).`);
    } else {
      foe.x = nx; foe.y = ny;
      if (t === "~" || t === "^") { foe.hp -= 6; log(state, `You shove the ${foe.name} into the ${t === "~" ? "chasm" : "embers"} (-6)!`); }
      else if (t === "=") { foe.hp -= 3; log(state, `The ${foe.name} skids across the ice (-3).`); }
      else log(state, `You shove the ${foe.name} back a step.`);
    }
    if (foe.hp <= 0) kill(state, foe);
  } else if (action.type === "wait") {
    p.braced = true;
    log(state, "You brace behind your pack — next hit is halved, and foes show their intent.");
  } else if (action.type === "ring") {
    if (!p.gear.has("bell")) { log(state, "You have no bell to ring."); return state; }
    // The bell needs a few turns to stop humming: ringing cannot be
    // spammed to scatter (and chip) beasts every single turn.
    if (state.turn < state.bellReadyAt) {
      log(state, "The bell is still humming — give it a few turns."); return state;
    }
    state.bellReadyAt = state.turn + 3;
    ringBell(state);
  } else if (action.type === "eat") {
    if (!state.rations) { log(state, "No ration left."); return state; }
    if (p.hp >= p.maxHp) { log(state, "You are full — save the ration."); return state; }
    state.rations--;
    if (!state.rations) p.gear.delete("ration");
    const healed = Math.min(6, p.maxHp - p.hp);
    p.hp += healed;
    log(state, `You eat a trail ration (+${healed} HP).`);
  } else {
    spent = false;
  }
  if (!spent || state.over) return state;
  state.turn++;
  foesTurn(state);
  p.braced = false;
  return state;
}

function strike(state, foe) {
  const bonus = foe.intent === "windup" ? 2 : 0; // hitting a winding-up foe interrupts it
  const dmg = state.player.atk + bonus;
  foe.hp -= dmg;
  log(state, bonus ? `You interrupt the ${foe.name}'s lunge (-${dmg})!` : `You strike the ${foe.name} (-${dmg}).`);
  if (foe.hp <= 0) kill(state, foe);
  else if (bonus) foe.intent = "staggered";
}

function kill(state, foe) {
  state.kills++;
  log(state, `The ${foe.name} is bested.`);
  if (foe.boss && !state.objectiveDone) {
    state.objectiveDone = true;
    log(state, "The Pass Beast is driven from the pass!");
    changePass(state);
  }
}

function ringBell(state) {
  const p = state.player;
  let scattered = 0;
  for (const f of state.foes) {
    if (f.hp > 0 && dist(f, p) <= 4 && (f.shy || f.boss)) {
      f.intent = "flee"; scattered++;
      f.hp -= f.boss ? 3 : 1;
      if (f.hp <= 0) kill(state, f);
    }
  }
  log(state, scattered ? `Bell-song rolls out — ${scattered} beast(s) recoil!` : "The bell rings over empty stone.");
  // curse objective: ring beside the knot
  if (state.questKind === "curse" && !state.objectiveDone &&
      dist(p, state.objective) <= 2) {
    state.objectiveDone = true;
    log(state, "The curse-knot unravels at the bell's note!");
    changePass(state);
  }
  if (state.questKind === "beast" && !state.objectiveDone) {
    const boss = state.foes.find(f => f.boss && f.hp > 0);
    if (boss && boss.hp <= 6 && dist(p, boss) <= 5) {
      boss.hp = 0; kill(state, boss);
      log(state, "Wounded and bell-maddened, the Beast flees the pass for good!");
    }
  }
}

function onEnter(state) {
  const p = state.player;
  const region = regionOf(p.x, p.y);
  if (!state.visited.has(region)) {
    state.visited.add(region);
    log(state, `— ${REGION_NAMES[region]} (${state.visited.size}/9 regions) —`);
  }
  const item = itemAt(state, p.x, p.y);
  if (item) {
    state.items = state.items.filter(i => i !== item);
    if (item.kind === "clue") {
      state.clueFound = true;
      log(state, state.clueText);
    } else {
      // Rations stack: a second ration picked up while carrying one is
      // kept, not silently swallowed by the gear set.
      if (item.kind === "ration") state.rations++;
      p.gear.add(item.kind);
      log(state, `Picked up ${GEAR[item.kind].name} — ${GEAR[item.kind].use}.`);
    }
  }
  // objective pickup (relic) / arrival note
  if (!state.objectiveDone && p.x === state.objective.x && p.y === state.objective.y) {
    if (state.questKind === "relic") {
      state.objectiveDone = true;
      log(state, "You lift the Bellheart Relic — it hums like a struck bell. Now get back to the trailhead (<)!");
      changePass(state);
    } else if (state.questKind === "curse") {
      log(state, "The curse-knot pulses here. Ring a hand bell beside it (R).");
    } else {
      log(state, "Beast-sign everywhere. Wound the Beast, then ring the bell (R) to drive it out.");
    }
  }
  if (state.grid[p.y][p.x] === "<") {
    if (state.objectiveDone) {
      state.over = true; state.won = true;
      log(state, outcome(state));
    } else if (state.turn > 0) {
      log(state, "The trailhead. The mountain will not let you leave the quest undone.");
    }
  }
}

function foesTurn(state) {
  const p = state.player;
  for (const f of state.foes) {
    if (f.hp <= 0 || state.over) continue;
    const d = dist(f, p);
    if (f.intent === "staggered") { f.intent = "prowl"; continue; }
    if (f.intent === "flee") {
      stepToward(state, f, p, -1);
      if (d > 7) f.intent = "prowl";
      continue;
    }
    if (d === 1) {
      if (f.intent === "windup") {
        let dmg = f.atk + 1;
        if (p.braced) dmg = Math.ceil(dmg / 2);
        if (f.shy && p.gear.has("lantern")) dmg = Math.max(1, dmg - 1);
        hurt(state, dmg, `The ${f.name} lunges`);
        f.intent = "prowl";
      } else {
        f.intent = "windup"; // telegraphed: strike/shove/brace/move next turn
      }
    } else if (d <= (state.changed ? 9 : 7)) {
      f.intent = "hunt";
      stepToward(state, f, p, 1);
    } else {
      f.intent = "prowl";
    }
  }
}

function stepToward(state, f, p, sign) {
  const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
    .map(([dx, dy]) => ({ x: f.x + dx, y: f.y + dy }))
    .filter(c => c.x >= 0 && c.y >= 0 && c.x < W && c.y < H &&
      !BLOCKING.has(state.grid[c.y][c.x]) && !foeAt(state, c.x, c.y) &&
      !(c.x === p.x && c.y === p.y))
    .sort((a, b) => sign * (dist(a, p) - dist(b, p)));
  if (options.length) { f.x = options[0].x; f.y = options[0].y; }
}
