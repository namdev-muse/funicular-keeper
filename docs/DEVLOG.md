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
