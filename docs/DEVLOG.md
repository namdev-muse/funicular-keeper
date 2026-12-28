# The Funicular Keeper — devlog

## v0.1.0 — M1 core (2026-12-28, chained by The Dry Dock finale)

Game #73, third 3D game of the loop. Built locally by the chain;
the first milestone run (22:20) creates the repo, enables Pages,
uploads, verifies live, and playtests Journey I for the FUN gate.

- **One readable verb: dispatch the funicular.** Red and cream
  cabins on one cable over 3–5 stations; hauling one up hauls the
  other down. Load/unload manifest lines (click or number keys),
  balance allowance per journey, named free denials, daylight
  turn limit, S/A/B rank vs exact solver par.
- **3 solver-certified journeys:** I The First Haul (par 8/11),
  II The Passing Loop (13/16), III The Keeper's Manifest (18/25).
  Exact A* over the full sim state, replayed through the real
  rules. Optimal lines choose cabins at the passing loop (the
  letters ride cream down in I; Elsa boards red on the return
  pass in III) — counterweight choice, found by the solver.
- **Bot gates:** no-input, dispatch-spam and greedy bots lose
  I–III; random 0/300 on II–III (2/300 on teaching Journey I);
  haul-up-only fails II–III.
- **Depth systems bound + smoke-tested, sealed in play:** wind
  gusts load the upper cabin on a 4-beat schedule (VII), cable
  ice after 3 idle turns makes the next haul slip unless sanded
  (VIII), brake heat refuses hauls at 3 until cooled (IX).
  Tells drawn from day one: windsock, pale cable, brake drum;
  "?" chips on the ticket.
- **Identity:** alpine dawn — pine slope, snow ridge, red/cream
  cabins, ticket-stub UI (cream card, perforated edge, pine ink,
  cabin-red punch seals, serif display). Menu over the live
  animated slope, 12 season-ticket cards (I–III open), how /
  settings / pause / end overlays, balance beam + daylight bar
  on the HUD ticket, synthesized bell/clunk/chime audio.
- **Tests:** smoke, bot, tail-check, headless render-check +
  screenshot sweep (see milestone-M1.md for totals).

## v0.2.0 — M2 six journeys (2026-12-29, 00:20 run)

- **Journeys IV–VI, sawtooth pacing:** IV The Heavy Sledge is the
  rest beat after III (par 13/16, but the cable allows only ±1 and
  Tomas rides only partway down); V Market Morning squeezes cabin
  capacity to four (par 20/25); VI The Long Manifest is the spike —
  six stations, seven lines, the mountain crossed twice (par
  26/33). All solver-certified; random 0/300, no-input,
  dispatch-spam, greedy and haul-up-only bots lose IV–VI.
- **Depth seeds more visible:** the windsock streams and flutters
  (red/cream bands), a pale sheen travels the cable, and the brake
  drum's spokes spin with each haul and settle. Still sealed —
  wind VII, ice VIII, brake IX.
- **Ticket readout ownership:** the journey sub-line now names
  cabin capacity and the cable's balance allowance, so no rule
  lives only in a denial. Manifest rows tightened for 7-line
  journeys.
- Solver open list is now a binary heap (Journey VI par search
  4.3s → ~0.3s, still exact A*).
