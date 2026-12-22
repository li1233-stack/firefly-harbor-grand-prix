![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)
![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/li1233-stack/firefly-harbor-grand-prix/rank.svg)
![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/li1233-stack/firefly-harbor-grand-prix/reward.svg)

[Entering the make.fun kart racer bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

# Firefly Harbor Grand Prix

A lantern-lit kart racer around a night harbour: eight karts on the grid,
three laps past the lighthouse hairpin, the fish-market S-bend and the
ferris wheel, and a plank-bridge shortcut across the shallows for drivers
brave enough to thread it. You start eighth in Pip's teal kart and have to
earn every place — first across the checkered finish wins.

- **Drift with intent:** hold Shift through a bend to charge a boost in two
  tiers, release to fire it. The charge bar and spark colours tell you when.
- **Items that turn races:** Ember Pepper (boost), Soap Bubble (shield),
  Squid Ink (spins the kart ahead, exactly once), Harbour Anchor (drags
  the leader back) and Gull Feather (light handling). Odds lean toward the
  back of the pack, so comebacks are always on.
- **Seven rival drivers** with names, colours, racing lines and item
  timing of their own; live standings, a minimap, lap counter, best-lap
  timing and a podium classification at the finish.
- Wet grass slows you down, the bridge does not — if you can hold the line.

## How to play

- **Drive:** WASD or arrow keys
- **Drift:** hold Shift (or Space) while steering, release for boost
- **Use item:** E, Enter, or click
- **Pause:** P · **Mute:** M · **Restart:** R

## Running it

Serve the `game/` folder with any static HTTP server and open
`index.html` in a desktop browser. No build step and no network requests:
the harbour is painted with canvas vector shapes and every sound — engine,
drift squeal, item chimes, countdown — is a tiny WebAudio synth.

`node main.ts` packages `game/` and `screenshots/` into
`MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json`.

## Layout

- `game/src/main.js` — race director: countdown, laps, items, standings
- `game/src/karts.js` — kart physics, drift/boost model, rival AI
- `game/src/track.js` — the harbour circuit spline, bridge, crate rows
- `game/src/render.js` — pre-rendered harbour, karts, HUD, menus, podium
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — WebAudio synth sounds
- `game/src/config.js` — racers, items, palette, seeded RNG
- `vendor/makefun-game.ts` — the kit's dossier builder, unchanged

MIT licensed; see `LICENSE`.
