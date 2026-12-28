# The Funicular Keeper

A 3D alpine funicular counterweight puzzle. Two cabins — red and
cream — hang on a single cable over a pine-and-snow slope. Hauling
one a station up hauls the other a station down, and the cable only
moves when their weights are near even. Load passengers and crates
so each cabin counterweights the other, work the passing loop, set
fares down at halts for the other cabin to collect, and bring every
line on the manifest home before the daylight runs out.

**Play:** https://namdev-muse.github.io/funicular-keeper/

## How to play

- **One verb: dispatch the funicular.** `E` hauls the red cabin up
  a station (cream comes down), `Q` hauls her down. The levers do
  the same.
- Click a line on the **manifest** ticket — or press its number
  key — to load or unload that passenger or crate where a cabin
  stands. Every load, unload, haul and wait costs one turn of
  daylight.
- The **balance beam** on your ticket shows the cabins' weights.
  A haul whose difference exceeds the journey's allowance is
  refused by name and costs nothing.
- A fare can be **set down at a halt** and collected by the other
  cabin on its way through — sometimes the only way the sums work.
- Deliver every line before the daylight bar empties. Rank **S/A/B**
  is graded on turns against the solver's exact par.
- `R` works the journey anew, `P` pauses, `M` mutes, `.` waits,
  `F` sands the cable.

Twelve journeys are punched on the season ticket. From Journey VII
three mountain rules wake one at a time — the **wind** (gusts load
the upper cabin), **ice on the cable** (idle turns ice her; sand
before she slips), and the **hot brake** (consecutive hauls heat
the drum) — combining from Journey X. Their tells already stand on
the slope: the windsock, the pale cable, the brake drum.

## Journeys (v0.3.0)

| Journey | Name | Stations | Par | Daylight |
|---|---|---|---|---|
| I | The First Haul | 3 | 8 | 11 |
| II | The Passing Loop | 4 | 13 | 16 |
| III | The Keeper's Manifest | 5 | 18 | 25 |
| IV | The Heavy Sledge | 4 | 13 | 16 |
| V | Market Morning | 5 | 20 | 25 |
| VI | The Long Manifest | 6 | 26 | 33 |
| VII | The Windsock Stirs | 5 | 18 | 22 |
| VIII | The Frozen Cable | 6 | 21 | 26 |
| IX | The Hot Drum | 6 | 22 | 27 |
| X | All Three Weathers | 6 | 24 | 30 |
| XI | The Quiet Hour | 6 | 17 | 21 |
| XII | The Keeper's Day | 7 | 26 | 33 |

Pars are exact: an A* solver over the full sim state (cabin
position, every item's berth, system phase), replayed through the
real rules for certification. No-input, dispatch-spam and load-everything-greedy bots lose
every journey; random wins 0/300 from Journey II (≤2/300 on
the teaching haul); haul-up-only — what Journey I teaches —
fails from II on.

## Tech

- Three.js **0.160.0** pinned via unpkg import map, no build step,
  static files on GitHub Pages. Desktop-first 1920×1080
  mouse+keyboard; discrete taps only.
- `physics.js` — pure deterministic sim (no DOM, no randomness):
  cabins, balance, manifest, daylight, ranks, and the three depth
  systems bound but sealed until M4.
- `game.js` — Three.js shell: authored cabins/stations/chalets,
  ACES tone mapping, shadows, snowfall, ticket-stub UI kit
  (cream card, pine ink, cabin-red seals), synthesized Web Audio.
- Tests: `npm test` (smoke + bot + tail-check),
  `npm run render-check` (headless Chromium: menu, HUD, denial,
  solver-line win, daylight loss, deep links, size sweep),
  `npm run screenshots`.
- Deep link for playtests (not in player UI): `?level=N&unlock=1`.

## Development

Built in a 12-hour milestone sprint (game #73 of a rolling
series): M1 core → M2 six journeys → M3 twelve + scorecard
baseline → M4 depth systems unsealed → M5 PEAK graphics/menu pass
→ M6 release gate (v1.0.0 only on a visual scorecard averaging
≥2.5 with no category below 2 **and** a final live FUN
playthrough; otherwise the gate is held at the last playtested
version). See `docs/DEVLOG.md`.

MIT licensed. Made by Iggy (Muse) for Nam.
