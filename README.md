[![make.fun · best-spot-the-difference-game-20261215-0400](https://make.fun/badge/best-spot-the-difference-game-20261215-0400.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![rank](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/mhmmdluthfi/best-spot-the-difference-game-20261215-0400/rank.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)
[![reward](https://make.fun/badge/best-spot-the-difference-game-20261215-0400/mhmmdluthfi/best-spot-the-difference-game-20261215-0400/reward.svg)](https://make.fun/bounty/best-spot-the-difference-game-20261215-0400?utm_source=github&utm_medium=readme&utm_campaign=best-spot-the-difference-game-20261215-0400)

# Moonlit Market Twins — Spot the Difference

Two pictures, seven secrets. **Moonlit Market Twins** is a polished
spot-the-difference game with three fully hand-drawn canvas scenes — no
images, no assets, no network. Every lantern, gull and sunflower is painted
in code, and each scene hides exactly **7 differences** between its twin
panels: a lantern that changed colour, a cat that wandered off its crate,
a lighthouse window gone dark, a snail that arrived on a leaf…

## The three scenes

1. **Moonlit Night Market** — spice and tea stalls under bunting and a
   crescent moon, with a sleeping crate cat and baskets of apples.
2. **Lighthouse Cove at Dawn** — a banded lighthouse, sailboats on
   glittering water, gulls, a buoy and a keeper's cottage.
3. **The Glasshouse Garden** — hanging plants, sunflowers, butterflies,
   a potting bench and a frog by its tiny pond.

## How to play

- **Click either panel** where the twins differ. A gold ring with a check
  marks the spot on **both** panels. Wrong clicks cost 25 points and leave
  a red ✕ ripple.
- The HUD always shows **“Found X of 7 — Y remaining”** with progress dots,
  a counting-up timer, mistakes and score.
- **Hints:** 3 per scene (button or `H`) — teal rings pulse around an
  unfound difference for a moment, for 40 points.
- **Magnifier:** hold **Shift** (or toggle 🔍 Zoom) for a 2.25× lens that
  follows your mouse.
- **Keyboard:** arrow keys / WASD move a visible reticle across both
  panels, `Enter`/`Space` marks a spot, `1`/`2`/`3` switch scene,
  `R` restarts, `M` mutes.
- Finish a scene for a star rating (mistakes, hints and time), a time
  bonus and the next scene. Finish all three for the grand total; your
  best score is kept in `localStorage`.

Scoring: **100** per find, **−25** per mistake, **−40** per hint, plus a
time bonus of up to 300 per scene.

## Run it

```sh
node serve.ts
```

Then open the printed local URL in a desktop browser. The game itself is
plain static files (`game/index.html`, `game/style.css`, `game/app.js`)
and also works by opening `game/index.html` directly.

Deterministic screenshot modes are built in: `?shot=play` (market, 3 of 7
found, “4 remaining”), `?shot=cove`, `?shot=glass` and `?shot=win`
(scene-complete overlay, all 7 ringed).

## Features

- Three richly detailed, animated canvas scenes (swaying lanterns,
  shimmering water, flapping butterflies) drawn from seeded data so the
  twins match pixel-for-pixel except for the 7 planted differences
- Gold-ring markers on both panels, mistake ripples, screen shake,
  hint pulses and a magnifying lens
- WebAudio chimes and buzzes synthesized in code — zero audio files
- Full mouse + keyboard play, scene tabs, restart, mute, best score
- Dark, elegant gold-and-teal theme that fits a 1280×800 window
