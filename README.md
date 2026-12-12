# When the Mountain Calls

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Hoshine-yosa/mountain-ascii-20261212/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Hoshine-yosa/mountain-ascii-20261212/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original ASCII roguelike for the desktop browser: a seeded mountain pass of nine connected regions, one @ adventurer on keyboard turns, and exactly one quest per seed (recover the Bellheart Relic, break the Pass Curse, or drive out the Pass Beast) with a true clue, gear that gates danger (rope/lantern/crampons/ember cloak/hand bell), telegraphed foe wind-ups with strike/shove/brace/ring/eat tactical choices, a pass that changes on the way back, and death ending the run with an outcome report. All art is ASCII drawn by the game's own code; no external assets. Play: `node serve.ts` then http://localhost:8080 (`?seed=N`, `?shot=start|play|end`). `main.ts` hands in `game/` + `screenshots/` + `dossier.json` via make.fun's vendored library.

## Run

Node 22, no dependencies: `node main.ts` (image/game entries write to `/output`, or `$MAKEFUN_OUTPUT_DIR` locally; trading bots speak the replay protocol on stdin/stdout).

## License

MIT — see LICENSE.
