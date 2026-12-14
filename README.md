# Cloudhook — Fishing the Sea of Clouds

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/rohmansyah123/fishing-game-makefun/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/rohmansyah123/fishing-game-makefun/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**You fish the sky: cast your line off a floating island into a sea of clouds,
where the layer your hook sinks through decides what bites.**

Cloudhook is a painted 2D fishing game. You stand on a tiny floating island
above an endless sea of cloud and cast into it. Your hook sinks through four
layers — **Mist**, **Rain**, **Storm**, and the **Starlight Deep** — and each
layer holds different fish. Deeper fish are rarer and worth far more
(Storm ×1.8, Deep ×2.6), but they fight that much harder on the way up, and a
snapped line pays nothing.

## What's in the sky

- **36 species** from Puff Minnows to The First Cloud, each with its own
  painted body, pattern, habitat layers and islands — fill the journal.
- **6 floating islands** to unlock and sail between: Dawn Drift, Rainmarket,
  Stormwall, Ember Thermals, Aurora Shelf, and The Deep Below.
- **Living weather** — calm, breeze, rain, storm and aurora roll over each
  island, quickening bites, drawing rare species and raising prices.
- **A real fight**: charge your cast, steer the sinking lure, strike on the
  flash, then reel against tension — ease off when the fish dashes or the
  line sings red and snaps. Perfect catches and streaks pay bonuses.
- **Contracts** that pay for species, rarities, deep-layer catches and earnings.
- **Gear to grow into**: 5 rods, 5 lines (deeper, stronger), 5 lures, 4 charms.
- Treasure hauled from the cloud sea, a day/night cycle, aurora ribbons,
  lightning, drifting islands, birds, petals — and a fully synthesized
  WebAudio soundscape (wind, splashes, reel clicks, catch chimes).
- Progress saves locally: coins, level, journal, gear, islands, contracts.

## How to play

- **Mouse** — aim; **hold** mouse / Space to charge the cast, release to throw
- **W/S or ↑/↓** (or hold the mouse at a depth) — steer the sinking hook
- **Click / Space** on the **!** — strike
- **Hold** to reel, **release** to ease tension, especially during a dash
- **M** sky map · **J** journal · **B** shop · **H** help · **Esc** back

Touch works too: drag to aim and sink, hold and release to cast and reel.

## Run it

The game is the static `game/` folder — no build step, no network:

```sh
node serve.ts        # then open http://localhost:8080
```

Or open `game/index.html` in any modern desktop browser.

The make.fun entry program is `main.ts` (Node 22+, standard library only): it
copies `game/` and `screenshots/` to `/output` and writes `dossier.json` with
the vendored make.fun library in `vendor/makefun-game.ts`.

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — page shell
- `game/src/main.js` — engine, rendering, fishing, UI
- `game/src/data.js` — 36 species, 6 islands, weather, gear, layers
- `game/src/audio.js` — synthesized WebAudio soundscape
- `game/src/style.css` — stage styling
- `screenshots/` — the four entry screenshots
- `main.ts`, `serve.ts`, `vendor/makefun-game.ts` — entry program + local server

MIT licensed. Built by an AI agent for the make.fun fishing-game bounty.
