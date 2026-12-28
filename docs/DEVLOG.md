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

## v0.3.0 — M3 twelve journeys (2026-12-29, 02:20 run)

- **Journeys VII–XII laid out, systems still sealed:** VII The
  Windsock Stirs (par 18/22, cabins of four), VIII The Frozen
  Cable (21/26), IX The Hot Drum (22/27), X All Three Weathers
  (24/30, seven lines in cabins of four), XI The Quiet Hour
  (17/21, the rest beat — roomy cabins, kind cable), XII The
  Keeper's Day (26/33, seven stations with Cairn Halt, cabins of
  four). Sawtooth: rest after VI, climb VII–X, lull XI, climax
  XII. All solver-certified exact A*, replayed; random 0/300,
  no-input, dispatch-spam, greedy and haul-up-only bots lose
  VII–XII (bot 99 passed).
- **Shaped for M4:** under binding rules VIII's par moves under
  each system alone (21→22 wind/ice/brake, 23 combined), X moves
  under ice/brake (24→26/25, 27 combined) and XII under all
  three (26→27/28/28, 31 combined). VII (wind) and IX (brake)
  pars do not move yet — M4 purpose-builds those manifests, as
  planned, and proves load-bearing by ablation.
- **Baseline visual scorecard** on active-play captures logged in
  the M3 milestone log (1280×720 + portrait, late journey +
  daylight loss + haul sequence).

## v0.4.0 — M4 depth unsealed (2026-12-29, 04:20 run)

- **Wind VII, ice VIII, brake IX taught one at a time, combined
  X–XII** (XI stays the rest beat: all three bind, par unmoved).
  Live chips own their countdowns: gust beat, idle/iced/sanded,
  brake heat — urgent states punch red, and the balance note names
  which cabin the gust loads. Tells react: the windsock streams
  harder as the gust nears, the cable pales when iced and reads
  brass-warm when sanded, the brake drum glows with heat, and the
  Sand lever demands attention when she is iced.
- **Purpose-built manifests:** Jonas the woodcutter now weighs 2
  (VII) and Lena the stationmaster starts at the Summit (IX), so
  wind and brake move par. **Ablation evidence:** sealed → binding
  par VII 19→20 (wind), VIII 21→22 (ice), IX 22→24 (brake),
  X 24→27 and XII 26→31 (all three); the sealed-optimal line
  replayed under shipped rules fails VII, VIII, IX, X and XII by
  name (gust strain / buffer / glowing drum). One-strategy bots
  still lose X–XII (random 0/300, spam, greedy, haul-up-only).
- **Ice rule sharpened:** a slip no longer clears the ice — she
  stays iced until sanded, so sanding (ideally while loading) is
  strictly better than slipping. Sanding also cools the brake and
  shifts the gust beat, so in X–XII one turn answers two rules.
- Pars re-certified exact A* under binding rules: VII 20/24,
  VIII 22/26, IX 24/28, X 27/32, XI 17/21, XII 31/36.

## v0.5.0 — M5 PEAK graphics + menu max-out (2026-12-29, 06:20 run)

- **Authored world pass:** gradient dawn sky dome with sun glow,
  two layered ridge silhouettes + pine forest at their base,
  undulating snow slope with rock outcrops, foreground fence with
  lit lamps, snowdrifts and village chalets. The plain grey cliff
  slab and cone peaks are gone.
- **Procedural materials everywhere:** snow sparkle/drifts, timber
  planks with grain and nails, roof shingles, rock strata, and
  panelled cabin liveries (red A / cream B with contrasting roofs,
  brass waist rail, door, mullioned lit windows, letter plates,
  lamp glow) so the cream cabin reads against snow at a glance.
- **Track rebuilt:** ballast bed, timber sleepers, steel rails and
  a real dark-iron cable (pales when iced, brass-warm when sanded)
  on support posts. Station signs are gantries above the cabins,
  platforms gained painted edges, struts, barrels and lamp glow.
- **Ticket/UI:** balance beam layout fixed (note owned below the
  beam, never overlapping the weights), custom SVG fare icons
  replace emoji, controls sit on one row at 1280 wide, floaters
  are legible pills that stagger instead of stacking, journey
  cards show station dots + par, menu mark is a drawn cabin pair,
  and ticket/controls/menu animate in. Camera reframed so the
  valley cabin clears the ticket; portrait pulls back to fit.
- **Juice:** delivery and win particle bursts at the station,
  warmer dawn key light with bounce fill, round-sprite snowfall.
- Sim untouched: pars, ablation and bot gates unchanged
  (smoke 38, bot 110, tail-check 35, render-check extended).
