// Deterministic screenshot poses: scripted play through the real rules,
// shared by the browser (?shot=start|play|end) and tools/make-shots.mjs.
import { generate } from "./world.js";
import { act } from "./rules.js";

// Deterministic poses for screenshots: scripted play through the real rules.
export function pose(name, poseSeed) {
  const s = generate(poseSeed);
  if (name === "start") return s;
  // greedy walk toward a target using the real move action (bump = strike)
  const walkTo = (tx, ty, maxSteps) => {
    // BFS over passable cells (hazards only with their gear), then walk it
    for (let step = 0; step < maxSteps && !s.over; step++) {
      if (s.player.x === tx && s.player.y === ty) break;
      const foe = s.foes.find(f => f.hp > 0 && Math.abs(f.x - s.player.x) + Math.abs(f.y - s.player.y) === 1);
      if (foe && foe.intent === "windup") { // interrupt rather than eat the lunge
        act(s, { type: "move", dx: Math.sign(foe.x - s.player.x), dy: Math.sign(foe.y - s.player.y) });
        continue;
      }
      const passable = (x, y) => {
        if (x < 0 || y < 0 || x >= 78 || y >= 30) return false;
        const t = s.grid[y][x], g = s.player.gear;
        if (t === "#" || t === "T") return false;
        if (t === "~" && !g.has("rope")) return false;
        if (t === "=" && !g.has("boots")) return false;
        if (t === "^" && !g.has("cloak")) return false;
        if (s.foes.some(f => f.hp > 0 && f.x === x && f.y === y)) return false;
        return true;
      };
      const prev = new Map(), queue = [[s.player.x, s.player.y]];
      prev.set(s.player.x + "," + s.player.y, null);
      let found = false;
      for (let head = 0; head < queue.length && !found; head++) {
        const [cx, cy] = queue[head];
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
          const nx = cx + dx, ny = cy + dy, k = nx + "," + ny;
          if (prev.has(k) || !passable(nx, ny)) continue;
          prev.set(k, [cx, cy]);
          if (nx === tx && ny === ty) { found = true; break; }
          queue.push([nx, ny]);
        }
      }
      if (!prev.has(tx + "," + ty)) {
        // target unreachable without hazards: head generally toward it
        act(s, { type: "move", dx: Math.sign(tx - s.player.x), dy: 0 });
        continue;
      }
      let cur = [tx, ty];
      while (prev.get(cur[0] + "," + cur[1]) &&
             !(prev.get(cur[0] + "," + cur[1])[0] === s.player.x &&
               prev.get(cur[0] + "," + cur[1])[1] === s.player.y)) {
        cur = prev.get(cur[0] + "," + cur[1]);
      }
      act(s, { type: "move", dx: cur[0] - s.player.x, dy: cur[1] - s.player.y });
      if (s.player.hp <= 8 && s.player.gear.has("ration")) act(s, { type: "eat" });
    }
  };
  const clue = s.items.find(i => i.kind === "clue");
  if (clue) walkTo(clue.x, clue.y, 140);
  const bell = s.items.find(i => i.kind === "bell");
  if (bell) walkTo(bell.x, bell.y, 140);
  if (name === "play") {
    // step toward the summit until a foe is near / winding up, for the shot
    walkTo(52, 12, 90);
    act(s, { type: "wait" });
    return s;
  }
  // end pose: finish the objective, feel the changed pass, head back
  walkTo(s.objective.x, s.objective.y, 220);
  if (s.questKind === "curse") act(s, { type: "ring" });
  if (s.questKind === "beast") {
    for (let i = 0; i < 30 && !s.objectiveDone && !s.over; i++) {
      const boss = s.foes.find(f => f.boss && f.hp > 0);
      if (!boss) break;
      if (Math.abs(boss.x - s.player.x) + Math.abs(boss.y - s.player.y) === 1) {
        act(s, { type: "move", dx: Math.sign(boss.x - s.player.x), dy: Math.sign(boss.y - s.player.y) });
      } else walkTo(boss.x, boss.y, 12);
      if (boss.hp <= 6) act(s, { type: "ring" });
    }
  }
  walkTo(s.start.x, s.start.y, 320);
  return s;
}

